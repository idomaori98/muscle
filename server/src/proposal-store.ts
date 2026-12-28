// What the coach proposes, changes to a plan or a whole new one: saving it, and what the user decides. A plan
// is written in one place only, approveProposal.
import type {
  NewPlanProposal,
  PlanChange,
  PlanDayInput,
  PlanInput,
  PlanProposal,
  ProposedPlan,
} from "@training/shared";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "./db.js";
import { deletePlan, getPlan, insertPlan, overwritePlan, type Tx } from "./plan-store.js";
import { planProposals, plans, type ProposalStatus, users } from "./schema.js";

export interface NewProposal {
  planId: string;
  // The plan's `updatedAt` as it was read when the changes were checked.
  planUpdatedAt: Date;
  changes: PlanChange[];
  reason: string;
}

// Saves a proposal that waits for the user. An earlier one still waiting for the same plan becomes
// outdated. Returns whether there was one, or null if this user has no such plan.
export async function createProposal(
  userId: string,
  proposal: NewProposal,
): Promise<{ replacedEarlier: boolean } | null> {
  return db.transaction(async (tx) => {
    // The lock makes two proposals for one plan wait for each other. Without it both could find
    // nothing to replace, and the second would break the rule of one waiting proposal.
    const [plan] = await tx
      .select({ id: plans.id })
      .from(plans)
      .where(and(eq(plans.id, proposal.planId), eq(plans.userId, userId)))
      .for("update");
    if (!plan) return null;

    const replaced = await tx
      .update(planProposals)
      .set({ status: "outdated", decidedAt: new Date() })
      .where(and(eq(planProposals.planId, plan.id), eq(planProposals.status, "pending")))
      .returning({ id: planProposals.id });
    await tx.insert(planProposals).values({ userId, ...proposal });
    return { replacedEarlier: replaced.length > 0 };
  });
}

// The new plan that waits for this user. The index in the schema keeps it at one.
const waitingNewPlan = (userId: string) =>
  and(
    eq(planProposals.userId, userId),
    eq(planProposals.status, "pending"),
    isNotNull(planProposals.newPlan),
  );

// Saves a whole new plan that waits for the user. An earlier one that still waits becomes outdated, because
// a correction is a whole plan too. Returns whether there was one.
export async function createNewPlanProposal(
  userId: string,
  { reason, ...newPlan }: ProposedPlan,
): Promise<{ replacedEarlier: boolean }> {
  return db.transaction(async (tx) => {
    // There is no plan to lock yet, so the user's row makes two new plans wait for each other. This kind of
    // lock does not block other writes that only point to the user, such as saving a workout.
    await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).for("no key update");
    const replaced = await tx
      .update(planProposals)
      .set({ status: "outdated", decidedAt: new Date() })
      .where(waitingNewPlan(userId))
      .returning({ id: planProposals.id });
    await tx.insert(planProposals).values({ userId, newPlan, reason });
    return { replacedEarlier: replaced.length > 0 };
  });
}

export async function getWaitingNewPlan(userId: string): Promise<NewPlanProposal | null> {
  const [row] = await db
    .select({
      id: planProposals.id,
      newPlan: planProposals.newPlan,
      reason: planProposals.reason,
      createdAt: planProposals.createdAt,
    })
    .from(planProposals)
    .where(waitingNewPlan(userId));
  if (!row?.newPlan) return null;
  return {
    id: row.id,
    plan: { ...row.newPlan, reason: row.reason },
    createdAt: row.createdAt.toISOString(),
  };
}

// The changes to existing plans that wait for this user, newest first.
export async function listPendingProposals(userId: string): Promise<PlanProposal[]> {
  const rows = await db
    .select({
      id: planProposals.id,
      planId: plans.id,
      planName: plans.name,
      changes: planProposals.changes,
      reason: planProposals.reason,
      createdAt: planProposals.createdAt,
    })
    .from(planProposals)
    .innerJoin(plans, eq(plans.id, planProposals.planId))
    .where(and(eq(planProposals.userId, userId), eq(planProposals.status, "pending")))
    .orderBy(desc(planProposals.createdAt));
  // Never empty here, because the join leaves out a new plan that waits: it has no plan_id.
  return rows.map((row) => ({
    ...row,
    changes: row.changes ?? [],
    createdAt: row.createdAt.toISOString(),
  }));
}

export type Decision =
  | "done"
  | "not-found"
  | "not-pending"
  | "plan-changed"
  // A new plan was approved, and this is the plan.
  | { createdPlanId: string };

// Writes the proposed changes to the plan, or the new plan, and closes the proposal, both or neither.
export async function approveProposal(userId: string, id: string): Promise<Decision> {
  return db.transaction(async (tx) => {
    const found = await lockProposal(tx, userId, id);
    if (!found) return "not-found";
    const { proposal, planUpdatedAt } = found;
    // A second tap, or a retry after a lost reply. It was already written once.
    if (proposal.status === "approved") {
      return proposal.newPlan && proposal.planId ? { createdPlanId: proposal.planId } : "done";
    }
    if (proposal.status !== "pending") return "not-pending";

    if (proposal.newPlan) {
      const createdPlanId = await insertPlan(tx, userId, toPlanInput(proposal.newPlan));
      await close(tx, id, "approved", createdPlanId);
      return { createdPlanId };
    }
    const { planId, changes } = proposal;
    // The database's check on the kinds of rows makes this impossible. It is here for the types.
    if (!planId || !changes || !planUpdatedAt) throw new Error(`Proposal ${id} has no plan or changes`);

    // Compared as JavaScript dates and not in SQL: Postgres keeps microseconds, which were lost when
    // the date was read and saved in the proposal.
    const unchanged = planUpdatedAt.getTime() === proposal.planUpdatedAt?.getTime();
    if (unchanged && changes.some((change) => change.kind === "remove-plan")) {
      // The proposal is deleted with its plan, so there is nothing to close.
      await deletePlan(userId, planId, tx);
      return "done";
    }

    const plan = unchanged ? await getPlan(userId, planId, tx) : null;
    const changed = plan && applyChanges(plan, changes);
    if (!changed) {
      await close(tx, id, "outdated");
      return "plan-changed";
    }

    await overwritePlan(tx, userId, planId, changed);
    await close(tx, id, "approved");
    return "done";
  });
}

export async function rejectProposal(userId: string, id: string): Promise<Decision> {
  return db.transaction(async (tx) => {
    const found = await lockProposal(tx, userId, id);
    if (!found) return "not-found";
    if (found.proposal.status === "rejected") return "done";
    if (found.proposal.status !== "pending") return "not-pending";
    await close(tx, id, "rejected");
    return "done";
  });
}

// Reads a proposal and locks it, with its plan if it has one, until the transaction ends. So two taps at once, or a
// save in the plan editor at the same moment, wait for each other.
async function lockProposal(tx: Tx, userId: string, id: string) {
  const mine = and(eq(planProposals.id, id), eq(planProposals.userId, userId));
  const [target] = await tx
    .select({ planId: planProposals.planId })
    .from(planProposals)
    .where(mine);
  if (!target) return null;

  // The plan first, in the same order as createProposal. With the opposite order each could hold
  // what the other waits for.
  const [plan] = target.planId
    ? await tx
        .select({ updatedAt: plans.updatedAt })
        .from(plans)
        .where(eq(plans.id, target.planId))
        .for("update")
    : [];
  // Read only now, because it may have changed while waiting for the lock.
  const [proposal] = await tx.select().from(planProposals).where(mine).for("update");
  // Not found when the plan was deleted in the meantime, which deletes its proposals too.
  return proposal ? { proposal, planUpdatedAt: plan?.updatedAt } : null;
}

// `createdPlanId` is only for a new plan that was approved.
async function close(
  tx: Tx,
  id: string,
  status: Exclude<ProposalStatus, "pending">,
  createdPlanId?: string,
) {
  await tx
    .update(planProposals)
    .set({ status, decidedAt: new Date(), ...(createdPlanId && { planId: createdPlanId }) })
    .where(eq(planProposals.id, id));
}

// Only what a plan holds, without what the card shows, such as the names and the warnings.
const toPlanInput = ({ name, days }: Omit<ProposedPlan, "reason">): PlanInput => ({
  name,
  days: days.map((day) => ({
    name: day.name,
    exercises: day.exercises.map(({ exerciseId, sets }) => ({ exerciseId, sets })),
  })),
});

// The plan with the changes in it, or null if a change points to a place that does not exist.
function applyChanges(plan: PlanInput, changes: PlanChange[]): PlanInput | null {
  // Built field by field, because a plan that was read also has the ids of its days and exercises,
  // and writing it gives new ones.
  const result: PlanInput = {
    name: plan.name,
    days: plan.days.map((day) => ({
      name: day.name,
      exercises: day.exercises.map(({ exerciseId, sets }) => ({ exerciseId, sets })),
    })),
  };
  // An emptied place stays in the list until the end, because every change counts the exercises as
  // they were before the proposal.
  const days: (PlanDayInput["exercises"][number] | null)[][] = result.days.map((day) => day.exercises);
  for (const change of changes) {
    if (change.kind !== "sets" && change.kind !== "replace" && change.kind !== "remove") continue;
    const day = days[change.dayIndex];
    const exercise = day?.[change.exerciseIndex];
    if (!day || !exercise) return null;
    if (change.kind === "remove") {
      day[change.exerciseIndex] = null;
      continue;
    }
    if (change.kind === "replace") exercise.exerciseId = change.newExerciseId;
    exercise.sets = change.after;
  }

  // From the last place to the first, because an added exercise moves those after it. Two that go
  // to the same place are added in reverse, so they end up in the order they were proposed.
  const additions = changes.filter((change) => change.kind === "add");
  for (const change of additions.reverse().sort((a, b) => b.position - a.position)) {
    const day = days[change.dayIndex];
    if (!day || change.position > day.length) return null;
    day.splice(change.position, 0, { exerciseId: change.newExerciseId, sets: change.after });
  }

  const removedDays = new Set(
    changes.flatMap((change) => (change.kind === "remove-day" ? [change.dayIndex] : [])),
  );
  result.days = result.days
    .map((day, index) => ({ ...day, exercises: days[index]!.filter((slot) => slot !== null) }))
    .filter((_, index) => !removedDays.has(index));
  // Never write a plan that the editor could not save.
  const valid = result.days.length > 0 && result.days.every((day) => day.exercises.length > 0);
  return valid ? result : null;
}
