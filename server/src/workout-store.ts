// Writing workouts. Like plan-store.ts, the router stays thin and the tables are touched
// only here.
import type { WorkoutInput } from "@training/shared";
import { and, eq } from "drizzle-orm";
import { db } from "./db.js";
import { plans, workoutSets, workouts } from "./schema.js";
import { weightToDb } from "./weights.js";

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
