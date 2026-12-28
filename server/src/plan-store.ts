// Reading and writing whole plans. The router only parses the request and picks the
// status code; everything that touches the plan tables is here, so the same functions
// can later serve the update (7c) and the agent's approved proposals (B2).
import type {
  Equipment,
  Plan,
  PlanInput,
  PlanSummary,
  PlannedExercise,
  PlannedSetInput,
} from "@training/shared";
import { and, count, desc, eq, inArray, max } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import { db } from "./db.js";
import { exercises, planDays, plannedExercises, plannedSets, plans, workouts } from "./schema.js";
import { weightFromDb, weightToDb } from "./weights.js";

// The equipment of each of `ids` that is in the exercise library; an unknown id is not in
// the map. Checked before writing so that a bad id is a clear 400, not a foreign key error
// (500), and so that the weight rule (`requiresWeight`) can be applied.
export async function getExerciseEquipment(ids: string[]): Promise<Map<string, Equipment>> {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return new Map();
  const rows = await db
    .select({ id: exercises.id, equipment: exercises.equipment })
    .from(exercises)
    .where(inArray(exercises.id, unique));
  return new Map(rows.map((row) => [row.id, row.equipment]));
}

// A transaction that is already open.
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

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

  const exercisesWithIds = input.days.flatMap((day, dayIndex) =>
    day.exercises.map((exercise, position) => ({
      id: randomUUID(),
      planDayId: dayRows[dayIndex]!.id,
      position,
      ...exercise,
    })),
  );
  await tx.insert(plannedExercises).values(
    exercisesWithIds.map(({ id, planDayId, exerciseId, position }) => ({
      id,
      userId,
      planDayId,
      exerciseId,
      position,
    })),
  );

  await tx.insert(plannedSets).values(
    exercisesWithIds.flatMap((exercise) =>
      exercise.sets.map((set, index) => ({
        userId,
        plannedExerciseId: exercise.id,
        setNumber: index + 1,
        reps: set.reps,
        weight: set.weight === null ? null : weightToDb(set.weight),
      })),
    ),
  );
}

// Saves a plan with all its days and exercises, or nothing: one transaction.
export async function createPlan(userId: string, input: PlanInput): Promise<Plan> {
  const planId = await db.transaction((tx) => insertPlan(tx, userId, input));

  // Read it back so the response is exactly what GET returns (with the new ids).
  const created = await getPlan(userId, planId);
  if (!created) throw new Error("Plan vanished right after it was created");
  return created;
}

// The writing itself, inside a transaction the caller opened, so that approving a new plan can create it
// and close the proposal together. Returns the new plan's id.
export async function insertPlan(tx: Tx, userId: string, input: PlanInput): Promise<string> {
  const planId = randomUUID();
  await tx.insert(plans).values({ id: planId, userId, name: input.name });
  await insertDays(tx, userId, planId, input);
  return planId;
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
  const found = await db.transaction((tx) => overwritePlan(tx, userId, planId, input));
  return found ? getPlan(userId, planId) : null;
}

// The writing itself, inside a transaction the caller opened, so that approving a proposal can
// write the plan and close the proposal together. Returns false if this user has no such plan.
export async function overwritePlan(
  tx: Tx,
  userId: string,
  planId: string,
  input: PlanInput,
): Promise<boolean> {
  const updated = await tx
    .update(plans)
    .set({ name: input.name, updatedAt: new Date() })
    .where(and(eq(plans.id, planId), eq(plans.userId, userId)))
    .returning({ id: plans.id });
  if (updated.length === 0) return false;

  await tx.delete(planDays).where(and(eq(planDays.planId, planId), eq(planDays.userId, userId)));
  await insertDays(tx, userId, planId, input);
  return true;
}

// Deletes a plan; its days, exercises and planned sets go with it (cascade). Past workouts
// stay, with their `plan_id` set to null. Returns false if this user has no such plan. Inside a
// transaction, pass it as `from`.
export async function deletePlan(
  userId: string,
  planId: string,
  from: Pick<Tx, "delete"> = db,
): Promise<boolean> {
  const deleted = await from
    .delete(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, userId)))
    .returning({ id: plans.id });
  return deleted.length > 0;
}

// One plan with its days and exercises in order, or null if this user has no such plan.
// Every query filters by `userId`, so one user can never read another's plan. Inside a transaction,
// pass it as `from`.
export async function getPlan(
  userId: string,
  planId: string,
  from: Pick<Tx, "select"> = db,
): Promise<Plan | null> {
  const [plan] = await from
    .select({ id: plans.id, name: plans.name })
    .from(plans)
    .where(and(eq(plans.id, planId), eq(plans.userId, userId)));
  if (!plan) return null;

  const days = await from
    .select({ id: planDays.id, name: planDays.name })
    .from(planDays)
    .where(and(eq(planDays.planId, planId), eq(planDays.userId, userId)))
    .orderBy(planDays.position);

  // planned_exercises has no plan id, so join through the days to get this plan's rows.
  // One row per set, sorted by exercise and then by set.
  const rows = await from
    .select({
      id: plannedExercises.id,
      planDayId: plannedExercises.planDayId,
      exerciseId: plannedExercises.exerciseId,
      reps: plannedSets.reps,
      weight: plannedSets.weight,
    })
    .from(plannedExercises)
    .innerJoin(planDays, eq(plannedExercises.planDayId, planDays.id))
    .innerJoin(plannedSets, eq(plannedSets.plannedExerciseId, plannedExercises.id))
    .where(and(eq(planDays.planId, planId), eq(plannedExercises.userId, userId)))
    .orderBy(plannedExercises.position, plannedExercises.id, plannedSets.setNumber);

  // The rows come sorted, so the sets of one exercise are next to each other, and pushing
  // in order keeps each day sorted.
  const byDay = new Map<string, PlannedExercise[]>();
  for (const row of rows) {
    const list = byDay.get(row.planDayId) ?? [];
    let exercise = list.at(-1);
    if (exercise?.id !== row.id) {
      exercise = { id: row.id, exerciseId: row.exerciseId, sets: [] };
      list.push(exercise);
      byDay.set(row.planDayId, list);
    }
    exercise.sets.push({
      reps: row.reps,
      weight: row.weight === null ? null : weightFromDb(row.weight),
    });
  }

  return {
    id: plan.id,
    name: plan.name,
    days: days.map((day) => ({ id: day.id, name: day.name, exercises: byDay.get(day.id) ?? [] })),
  };
}

// The user's plans, newest first, each with its number of days.
export async function listPlans(userId: string): Promise<PlanSummary[]> {
  const rows = await db
    .select({ id: plans.id, name: plans.name, dayCount: count(planDays.id) })
    .from(plans)
    .leftJoin(planDays, eq(planDays.planId, plans.id))
    .where(eq(plans.userId, userId))
    .groupBy(plans.id)
    .orderBy(desc(plans.createdAt));
  return rows;
}

// A whole plan as the coach reads it: names instead of ids.
export interface NamedPlan {
  // For saving a proposal, not for the model.
  id: string;
  updatedAt: Date;
  name: string;
  // When a workout of this plan was last finished, or null if there is none.
  lastWorkoutAt: string | null;
  days: {
    name: string;
    exercises: { name: string; equipment: Equipment; sets: PlannedSetInput[] }[];
  }[];
}

// All the user's plans with everything in them, newest first. One query for all the plans, and not
// getPlan for each, which would make three queries per plan, and one for when each was last used.
export async function getNamedPlans(userId: string): Promise<NamedPlan[]> {
  // By plan id and not by the name saved in the workout, so a renamed plan still counts.
  const lastWorkouts = await db
    .select({ planId: workouts.planId, finishedAt: max(workouts.finishedAt) })
    .from(workouts)
    .where(eq(workouts.userId, userId))
    .groupBy(workouts.planId);
  const lastByPlan = new Map(lastWorkouts.map((row) => [row.planId, row.finishedAt]));

  const rows = await db
    .select({
      planId: plans.id,
      planName: plans.name,
      updatedAt: plans.updatedAt,
      dayId: planDays.id,
      dayName: planDays.name,
      plannedExerciseId: plannedExercises.id,
      name: exercises.name,
      equipment: exercises.equipment,
      reps: plannedSets.reps,
      weight: plannedSets.weight,
    })
    .from(plans)
    .innerJoin(planDays, eq(planDays.planId, plans.id))
    .innerJoin(plannedExercises, eq(plannedExercises.planDayId, planDays.id))
    .innerJoin(exercises, eq(exercises.id, plannedExercises.exerciseId))
    .innerJoin(plannedSets, eq(plannedSets.plannedExerciseId, plannedExercises.id))
    .where(eq(plans.userId, userId))
    // The ids keep the rows of one plan, day or exercise together when the values before them are equal.
    .orderBy(
      desc(plans.createdAt),
      plans.id,
      planDays.position,
      planDays.id,
      plannedExercises.position,
      plannedExercises.id,
      plannedSets.setNumber,
    );

  // The rows come sorted, so a new id means the next plan, day or exercise starts.
  const result: NamedPlan[] = [];
  let previous: (typeof rows)[number] | undefined;
  for (const row of rows) {
    if (row.planId !== previous?.planId) {
      const lastWorkoutAt = lastByPlan.get(row.planId)?.toISOString() ?? null;
      result.push({
        id: row.planId,
        updatedAt: row.updatedAt,
        name: row.planName,
        lastWorkoutAt,
        days: [],
      });
    }
    const { days } = result.at(-1)!;
    if (row.dayId !== previous?.dayId) days.push({ name: row.dayName, exercises: [] });
    const day = days.at(-1)!;
    if (row.plannedExerciseId !== previous?.plannedExerciseId) {
      day.exercises.push({ name: row.name, equipment: row.equipment, sets: [] });
    }
    day.exercises.at(-1)!.sets.push({
      reps: row.reps,
      weight: row.weight === null ? null : weightFromDb(row.weight),
    });
    previous = row;
  }
  return result;
}
