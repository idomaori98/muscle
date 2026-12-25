// Reading and writing whole plans. The router only parses the request and picks the
// status code; everything that touches the plan tables is here, so the same functions
// can later serve the update (7c) and the agent's approved proposals (B2).
import type { Plan, PlanInput, PlanSummary, PlannedExercise } from "@training/shared";
import { and, count, desc, eq, exists, inArray, isNull } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import { exercises, planDays, plannedExercises, plans, users } from "./schema.js";

// The database stores weights as `numeric`, which the driver returns as strings
// ("62.50"). The API speaks numbers, and this is the only place that converts.
const weightToDb = (value: number | null) => (value === null ? null : value.toFixed(2));
const weightFromDb = (value: string | null) => (value === null ? null : Number(value));

// Returns the ids from `ids` that are not in the exercise library. Checked before
// writing so that a bad id is a clear 400, not a foreign key error (500).
export async function findUnknownExerciseIds(ids: string[]): Promise<string[]> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return [];
  const rows = await db
    .select({ id: exercises.id })
    .from(exercises)
    .where(inArray(exercises.id, unique));
  const known = new Set(rows.map((row) => row.id));
  return unique.filter((id) => !known.has(id));
}

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// Writes the days and exercises of a plan, inside a transaction the caller opened.
// Every row gets the same `userId`, so a child's owner always equals its parent's.
// Ids are generated here (not by the database) so each child can name its parent
// without depending on the order that INSERT ... RETURNING happens to give back.
async function insertDays(tx: Tx, userId: string, planId: string, input: PlanInput) {
  const dayRows = input.days.map((day, dayIndex) => ({
    id: randomUUID(),
    userId,
    planId,
    name: day.name,
    position: dayIndex,
  }));
  await tx.insert(planDays).values(dayRows);

  const exerciseRows = input.days.flatMap((day, dayIndex) =>
    day.exercises.map((exercise, exerciseIndex) => ({
      userId,
      planDayId: dayRows[dayIndex]!.id,
      exerciseId: exercise.exerciseId,
      position: exerciseIndex,
      sets: exercise.sets,
      repMin: exercise.repMin,
      repMax: exercise.repMax,
      workingWeight: weightToDb(exercise.workingWeight),
      weightStep: weightToDb(exercise.weightStep)!,
    })),
  );
  await tx.insert(plannedExercises).values(exerciseRows);
}

// Saves a plan with all its days and exercises, or nothing: one transaction. If the user
// has no active plan, the new one becomes active; an existing choice is never replaced.
export async function createPlan(userId: string, input: PlanInput): Promise<Plan> {
  const planId = randomUUID();

  await db.transaction(async (tx) => {
    await tx.insert(plans).values({ id: planId, userId, name: input.name });
    await insertDays(tx, userId, planId, input);
    await tx
      .update(users)
      .set({ activePlanId: planId })
      .where(and(eq(users.id, userId), isNull(users.activePlanId)));
  });

  // Read it back so the response is exactly what GET returns (with the new ids).
  const created = await getPlan(userId, planId);
  if (!created) throw new Error("Plan vanished right after it was created");
  return created;
}

// Replaces a plan's name, days and exercises with `input`, in one transaction: if any
// step fails the old plan stays untouched. The plan keeps its id; days and exercises get
// new ids (deleting the old days cascades to their exercises). Returns null if this user
// has no such plan, and then nothing is written.
export async function replacePlan(
  userId: string,
  planId: string,
  input: PlanInput,
): Promise<Plan | null> {
  const found = await db.transaction(async (tx) => {
    const updated = await tx
      .update(plans)
      .set({ name: input.name, updatedAt: new Date() })
      .where(and(eq(plans.id, planId), eq(plans.userId, userId)))
      .returning({ id: plans.id });
    if (updated.length === 0) return false;

    await tx.delete(planDays).where(and(eq(planDays.planId, planId), eq(planDays.userId, userId)));
    await insertDays(tx, userId, planId, input);
    return true;
  });
  return found ? getPlan(userId, planId) : null;
}

// Sets the user's active plan, or clears it with null. Returns false, and changes nothing,
// if this user has no such plan. The ownership check is part of the UPDATE itself, so it
// takes one query and there is no gap between checking and writing.
export async function setActivePlan(userId: string, planId: string | null): Promise<boolean> {
  const ownsPlan =
    planId === null
      ? undefined
      : exists(
          db
            .select({ id: plans.id })
            .from(plans)
            .where(and(eq(plans.id, planId), eq(plans.userId, userId))),
        );
  const updated = await db
    .update(users)
    .set({ activePlanId: planId })
    .where(and(eq(users.id, userId), ownsPlan))
    .returning({ id: users.id });
  return updated.length > 0;
}

// One plan with its days and exercises in order, or null if this user has no such plan.
// Every query filters by `userId`, so one user can never read another's plan.
export async function getPlan(userId: string, planId: string): Promise<Plan | null> {
  const [plan] = await db
    .select({ id: plans.id, name: plans.name })
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, userId)));
  if (!plan) return null;

  const days = await db
    .select({ id: planDays.id, name: planDays.name })
    .from(planDays)
    .where(and(eq(planDays.planId, planId), eq(planDays.userId, userId)))
    .orderBy(planDays.position);

  // planned_exercises has no plan id, so join through the days to get this plan's rows.
  const rows = await db
    .select({
      id: plannedExercises.id,
      planDayId: plannedExercises.planDayId,
      exerciseId: plannedExercises.exerciseId,
      sets: plannedExercises.sets,
      repMin: plannedExercises.repMin,
      repMax: plannedExercises.repMax,
      workingWeight: plannedExercises.workingWeight,
      weightStep: plannedExercises.weightStep,
    })
    .from(plannedExercises)
    .innerJoin(planDays, eq(plannedExercises.planDayId, planDays.id))
    .where(and(eq(planDays.planId, planId), eq(plannedExercises.userId, userId)))
    .orderBy(plannedExercises.position);

  // Rows come sorted by position, so pushing them in order keeps each day sorted.
  const byDay = new Map<string, PlannedExercise[]>();
  for (const row of rows) {
    const list = byDay.get(row.planDayId) ?? [];
    list.push({
      id: row.id,
      exerciseId: row.exerciseId,
      sets: row.sets,
      repMin: row.repMin,
      repMax: row.repMax,
      workingWeight: weightFromDb(row.workingWeight),
      weightStep: Number(row.weightStep),
    });
    byDay.set(row.planDayId, list);
  }

  return {
    id: plan.id,
    name: plan.name,
    days: days.map((day) => ({ id: day.id, name: day.name, exercises: byDay.get(day.id) ?? [] })),
  };
}

// The user's plans, newest first, each with its number of days and whether it is active.
export async function listPlans(userId: string): Promise<PlanSummary[]> {
  const rows = await db
    .select({
      id: plans.id,
      name: plans.name,
      dayCount: count(planDays.id),
      activePlanId: users.activePlanId,
    })
    .from(plans)
    .innerJoin(users, eq(users.id, plans.userId))
    .leftJoin(planDays, eq(planDays.planId, plans.id))
    .where(eq(plans.userId, userId))
    .groupBy(plans.id, users.id)
    .orderBy(desc(plans.createdAt));
  return rows.map(({ activePlanId, ...plan }) => ({ ...plan, isActive: plan.id === activePlanId }));
}
