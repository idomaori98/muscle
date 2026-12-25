// A finished workout, as the client sends it once, on Finish. The server validates the
// request with this schema, and the workout screen can check its form with the same rules.
import { z } from "zod";
import { MAX_EXERCISES_PER_DAY, weightSchema } from "./plan.js";

// A sanity cap only, like the ones in plan.ts.
export const MAX_SETS_PER_EXERCISE = 50;

// One set that was really done. 0 kg means no added weight (bodyweight).
export const workoutSetInputSchema = z.object({
  weight: weightSchema,
  reps: z.number().int().min(1).max(1000),
});

// Order is the array order, both of the exercises and of the sets.
export const workoutExerciseInputSchema = z.object({
  exerciseId: z.uuid(),
  sets: z.array(workoutSetInputSchema).min(1).max(MAX_SETS_PER_EXERCISE),
});

// The body of POST /workouts.
export const workoutInputSchema = z.object({
  // Created on the phone when the workout starts, so sending the same workout again (a
  // lost reply, weak signal) never creates a second one.
  id: z.uuid(),
  planId: z.uuid(),
  // What the user saw when the workout started. The plan may have changed since.
  planName: z.string().trim().min(1).max(80),
  dayName: z.string().trim().min(1).max(50),
  // The phone's clock. The order of the two is not checked: a clock that was changed in
  // the middle must not make a workout impossible to save.
  startedAt: z.iso.datetime(),
  finishedAt: z.iso.datetime(),
  // The answer to the question after Finish.
  useNextTime: z.boolean(),
  exercises: z.array(workoutExerciseInputSchema).min(1).max(MAX_EXERCISES_PER_DAY),
});

export type WorkoutSetInput = z.infer<typeof workoutSetInputSchema>;
export type WorkoutExerciseInput = z.infer<typeof workoutExerciseInputSchema>;
export type WorkoutInput = z.infer<typeof workoutInputSchema>;

// One item of GET /workouts/last-sets: what the user did the last time they did this
// exercise. An exercise done twice in that workout has two items, in order.
export interface LastSets {
  exerciseId: string;
  finishedAt: string;
  sets: WorkoutSetInput[];
}

// One row of the history list (GET /workouts).
export interface WorkoutSummary {
  id: string;
  planName: string;
  dayName: string;
  startedAt: string;
  finishedAt: string;
  exerciseCount: number;
  setCount: number;
}

// One saved workout (GET /workouts/:id). The exercises and sets are in the order they were
// done. Names and photos come from the exercise library, which the client already has.
export interface Workout {
  id: string;
  planName: string;
  dayName: string;
  startedAt: string;
  finishedAt: string;
  useNextTime: boolean;
  exercises: WorkoutExerciseInput[];
}

// One point of an exercise's chart (GET /workouts/exercise-history/:exerciseId): the sets
// of that exercise in one workout.
export interface ExerciseSession {
  workoutId: string;
  finishedAt: string;
  sets: WorkoutSetInput[];
}
