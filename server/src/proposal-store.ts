// The plan changes that the coach proposes: saving them, and what the user decides. The plan is written
// in one place only, approveProposal.
import type { PlanChange, PlanDayInput, PlanInput, PlanProposal } from "@training/shared";
import { and, desc, eq } from "drizzle-orm";
import { db } from "./db.js";
import { deletePlan, getPlan, overwritePlan, type Tx } from "./plan-store.js";
import { planProposals, plans, type ProposalStatus } from "./schema.js";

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

// The proposals that wait for this user, newest first.
export async function listPendingProposals(userId: string): Promise<PlanProposal[]> {
  const rows = await db
    .select({
      id: planProposals.id,
      planId: planProposals.planId,
      planName: plans.name,
      changes: planProposals.changes,
      reason: planProposals.reason,
      createdAt: planProposals.createdAt,
    })
    .from(planProposals)
    .innerJoin(plans, eq(plans.id, planProposals.planId))
    .where(and(eq(planProposals.userId, userId), eq(planProposals.status, "pending")))
    .orderBy(desc(planProposals.createdAt));
  return rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));
}

export type Decision = "done" | "not-found" | "not-pending" | "plan-changed";

// Writes the proposed changes to the plan and closes the proposal, both or neither.
export async function approveProposal(userId: string, id: string): Promise<Decision> {
  return db.transaction(async (tx) => {
    const found = await lockProposal(tx, userId, id);
    if (!found) return "not-found";
    const { proposal, planUpdatedAt } = found;
    // A second tap, or a retry after a lost reply. The changes were already written once.
    if (proposal.status === "approved") return "done";
    if (proposal.status !== "pending") return "not-pending";

    // Compared as JavaScript dates and not in SQL: Postgres keeps microseconds, which were lost when
    // the date was read and saved in the proposal.
    const unchanged = planUpdatedAt.getTime() === proposal.planUpdatedAt.getTime();
    if (unchanged && proposal.changes.some((change) => change.kind === "remove-plan")) {
      // The proposal is deleted with its plan, so there is nothing to close.
      await deletePlan(userId, proposal.planId, tx);
      return "done";
    }

    const plan = unchanged ? await getPlan(userId, proposal.planId, tx) : null;
    const changed = plan && applyChanges(plan, proposal.changes);
    if (!changed) {
      await close(tx, id, "outdated");
      return "plan-changed";
    }

    await overwritePlan(tx, userId, proposal.planId, changed);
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

// Reads a proposal and locks it with its plan until the transaction ends. So two taps at once, or a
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
  const [plan] = await tx
    .select({ updatedAt: plans.updatedAt })
    .from(plans)
    .where(eq(plans.id, target.planId))
    .for("update");
  // Read only now, because it may have changed while waiting for the lock.
  const [proposal] = await tx.select().from(planProposals).where(mine).for("update");
  // Null when the plan was deleted in the meantime, which deletes its proposals too.
  return plan && proposal ? { proposal, planUpdatedAt: plan.updatedAt } : null;
}

async function close(tx: Tx, id: string, status: Exclude<ProposalStatus, "pending">) {
  await tx
    .update(planProposals)
    .set({ status, decidedAt: new Date() })
    .where(eq(planProposals.id, id));
}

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
