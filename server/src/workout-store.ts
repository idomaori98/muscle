// Reading and writing workouts. Like plan-store.ts, the router stays thin and the tables are touched
// only here.
import type {
  Equipment,
  ExerciseSession,
  LastSets,
  Workout,
  WorkoutExerciseInput,
  WorkoutInput,
  WorkoutSetInput,
  WorkoutSummary,
} from "@training/shared";
import { and, count, countDistinct, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db.js";
import { exercises, plans, workoutSets, workouts } from "./schema.js";
import { weightFromDb, weightToDb } from "./weights.js";

// Saves a whole workout, or nothing: one transaction. Sending the same id again replaces
// what was saved, so a repeated request leaves one workout, with the latest numbers.
// Returns false, and writes nothing, if the id belongs to another user's workout.
export async function saveWorkout(userId: string, input: WorkoutInput): Promise<boolean> {
  return db.transaction(async (tx) => {
    // The plan may have been deleted while the workout was on the phone. The workout is
    // still worth saving, only without the link. This also ignores another user's plan.
    const [plan] = await tx
      .select({ id: plans.id })
      .from(plans)
      .where(and(eq(plans.id, input.planId), eq(plans.userId, userId)));

    const row = {
      planId: plan?.id ?? null,
      planName: input.planName,
      dayName: input.dayName,
      startedAt: new Date(input.startedAt),
      finishedAt: new Date(input.finishedAt),
      useNextTime: input.useNextTime,
    };
    const saved = await tx
      .insert(workouts)
      .values({ id: input.id, userId, ...row })
      .onConflictDoUpdate({
        target: workouts.id,
        set: row,
        setWhere: eq(workouts.userId, userId),
      })
      .returning({ id: workouts.id });
    if (saved.length === 0) return false;

    // Nothing to delete the first time; on a repeat this clears the previous sets.
    await tx.delete(workoutSets).where(eq(workoutSets.workoutId, input.id));
    await tx.insert(workoutSets).values(
      input.exercises.flatMap((exercise, exercisePosition) =>
        exercise.sets.map((set, setIndex) => ({
          userId,
          workoutId: input.id,
          exerciseId: exercise.exerciseId,
          exercisePosition,
          setNumber: setIndex + 1,
          weight: weightToDb(set.weight),
          reps: set.reps,
        })),
      ),
    );
    return true;
  });
}

// The user's saved workouts, newest first, each with how much was done in it.
export async function listWorkouts(userId: string): Promise<WorkoutSummary[]> {
  const rows = await db
    .select({
      id: workouts.id,
      planName: workouts.planName,
      dayName: workouts.dayName,
      startedAt: workouts.startedAt,
      finishedAt: workouts.finishedAt,
      // By place and not by exercise, so an exercise done twice counts twice.
      exerciseCount: countDistinct(workoutSets.exercisePosition),
      setCount: count(workoutSets.id),
    })
    .from(workouts)
    .innerJoin(workoutSets, eq(workoutSets.workoutId, workouts.id))
    .where(eq(workouts.userId, userId))
    .groupBy(workouts.id)
    .orderBy(desc(workouts.finishedAt));

  return rows.map((row) => ({
    ...row,
    startedAt: row.startedAt.toISOString(),
    finishedAt: row.finishedAt.toISOString(),
  }));
}

// One workout with its exercises and sets in order, or null if this user has no such workout.
export async function getWorkout(userId: string, workoutId: string): Promise<Workout | null> {
  const [workout] = await db
    .select({
      id: workouts.id,
      planName: workouts.planName,
      dayName: workouts.dayName,
      startedAt: workouts.startedAt,
      finishedAt: workouts.finishedAt,
      useNextTime: workouts.useNextTime,
    })
    .from(workouts)
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)));
  if (!workout) return null;

  const rows = await db
    .select({
      exerciseId: workoutSets.exerciseId,
      exercisePosition: workoutSets.exercisePosition,
      weight: workoutSets.weight,
      reps: workoutSets.reps,
    })
    .from(workoutSets)
    .where(and(eq(workoutSets.workoutId, workoutId), eq(workoutSets.userId, userId)))
    .orderBy(workoutSets.exercisePosition, workoutSets.setNumber);

  // The rows come sorted, so a new position means the next exercise starts.
  const exercises: WorkoutExerciseInput[] = [];
  let position: number | undefined;
  for (const row of rows) {
    if (row.exercisePosition !== position) {
      position = row.exercisePosition;
      exercises.push({ exerciseId: row.exerciseId, sets: [] });
    }
    exercises.at(-1)!.sets.push({ weight: weightFromDb(row.weight), reps: row.reps });
  }

  return {
    ...workout,
    startedAt: workout.startedAt.toISOString(),
    finishedAt: workout.finishedAt.toISOString(),
    exercises,
  };
}

// A whole workout with the names of its exercises, for a reader that has no exercise library.
export interface RecentWorkout {
  planName: string;
  dayName: string;
  finishedAt: string;
  exercises: { name: string; equipment: Equipment; sets: WorkoutSetInput[] }[];
}

// The user's last `limit` workouts with everything that was done in them, oldest first. Workouts
// saved with `useNextTime` false are included: they happened.
export async function getRecentWorkouts(userId: string, limit: number): Promise<RecentWorkout[]> {
  // The limit counts workouts, so it is applied before the join, which gives a row for each set.
  const recent = db
    .select()
    .from(workouts)
    .where(eq(workouts.userId, userId))
    .orderBy(desc(workouts.finishedAt), workouts.id)
    .limit(limit)
    .as("recent");

  const rows = await db
    .select({
      workoutId: recent.id,
      planName: recent.planName,
      dayName: recent.dayName,
      finishedAt: recent.finishedAt,
      exercisePosition: workoutSets.exercisePosition,
      name: exercises.name,
      equipment: exercises.equipment,
      weight: workoutSets.weight,
      reps: workoutSets.reps,
    })
    .from(recent)
    .innerJoin(workoutSets, eq(workoutSets.workoutId, recent.id))
    .innerJoin(exercises, eq(exercises.id, workoutSets.exerciseId))
    // The workout id keeps the sets of two workouts with the same finish time apart.
    .orderBy(recent.finishedAt, recent.id, workoutSets.exercisePosition, workoutSets.setNumber);

  // The rows come sorted, so a new id or position means the next workout or exercise starts.
  const result: RecentWorkout[] = [];
  let workoutId: string | undefined;
  let position: number | undefined;
  for (const row of rows) {
    if (row.workoutId !== workoutId) {
      workoutId = row.workoutId;
      position = undefined;
      result.push({
        planName: row.planName,
        dayName: row.dayName,
        finishedAt: row.finishedAt.toISOString(),
        exercises: [],
      });
    }
    const workout = result.at(-1)!;
    if (row.exercisePosition !== position) {
      position = row.exercisePosition;
      workout.exercises.push({ name: row.name, equipment: row.equipment, sets: [] });
    }
    workout.exercises.at(-1)!.sets.push({ weight: weightFromDb(row.weight), reps: row.reps });
  }
  return result;
}

// Every workout in which this user did this exercise, oldest first, as a chart reads it.
// Workouts saved with `useNextTime` false are included: they happened. An exercise done
// twice in one workout is one session with all its sets.
export async function getExerciseHistory(
  userId: string,
  exerciseId: string,
): Promise<ExerciseSession[]> {
  const rows = await db
    .select({
      workoutId: workoutSets.workoutId,
      finishedAt: workouts.finishedAt,
      weight: workoutSets.weight,
      reps: workoutSets.reps,
    })
    .from(workoutSets)
    .innerJoin(workouts, eq(workouts.id, workoutSets.workoutId))
    .where(and(eq(workoutSets.userId, userId), eq(workoutSets.exerciseId, exerciseId)))
    // The workout id keeps the sets of two workouts with the same finish time apart.
    .orderBy(
      workouts.finishedAt,
      workoutSets.workoutId,
      workoutSets.exercisePosition,
      workoutSets.setNumber,
    );

  const sessions: ExerciseSession[] = [];
  for (const row of rows) {
    if (sessions.at(-1)?.workoutId !== row.workoutId) {
      sessions.push({
        workoutId: row.workoutId,
        finishedAt: row.finishedAt.toISOString(),
        sets: [],
      });
    }
    sessions.at(-1)!.sets.push({ weight: weightFromDb(row.weight), reps: row.reps });
  }
  return sessions;
}

// Deletes a workout; its sets go with it (cascade). The "last time" numbers then come from
// the workout before it. Returns false if this user has no such workout.
export async function deleteWorkout(userId: string, workoutId: string): Promise<boolean> {
  const deleted = await db
    .delete(workouts)
    .where(and(eq(workouts.id, workoutId), eq(workouts.userId, userId)))
    .returning({ id: workouts.id });
  return deleted.length > 0;
}

// The sets of the last time this user did each of these exercises, in any plan. Workouts
// the user chose not to follow (`useNextTime` false) are skipped. An exercise that was
// never done is missing from the result.
export async function getLastSets(userId: string, exerciseIds: string[]): Promise<LastSets[]> {
  // DISTINCT ON keeps the first row of each exercise, and the order makes that row the
  // newest workout.
  const latest = db
    .selectDistinctOn([workoutSets.exerciseId], {
      exerciseId: workoutSets.exerciseId,
      workoutId: workoutSets.workoutId,
      finishedAt: workouts.finishedAt,
    })
    .from(workoutSets)
    .innerJoin(workouts, eq(workouts.id, workoutSets.workoutId))
    .where(
      and(
        eq(workoutSets.userId, userId),
        inArray(workoutSets.exerciseId, exerciseIds),
        eq(workouts.useNextTime, true),
      ),
    )
    .orderBy(workoutSets.exerciseId, desc(workouts.finishedAt))
    .as("latest");

  const rows = await db
    .select({
      exerciseId: workoutSets.exerciseId,
      exercisePosition: workoutSets.exercisePosition,
      finishedAt: latest.finishedAt,
      weight: workoutSets.weight,
      reps: workoutSets.reps,
    })
    .from(workoutSets)
    .innerJoin(
      latest,
      and(
        eq(latest.workoutId, workoutSets.workoutId),
        eq(latest.exerciseId, workoutSets.exerciseId),
      ),
    )
    .orderBy(workoutSets.exerciseId, workoutSets.exercisePosition, workoutSets.setNumber);

  // One item per place in the workout, so an exercise done twice is not mixed into one list.
  const items = new Map<string, LastSets>();
  for (const row of rows) {
    const key = `${row.exerciseId}:${row.exercisePosition}`;
    const item = items.get(key) ?? {
      exerciseId: row.exerciseId,
      finishedAt: row.finishedAt.toISOString(),
      sets: [],
    };
    item.sets.push({ weight: weightFromDb(row.weight), reps: row.reps });
    items.set(key, item);
  }
  return [...items.values()];
}
