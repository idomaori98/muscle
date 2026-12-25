// The training plan as it travels between the client and the API: one nested object
// (plan -> days -> exercises). The same zod schemas validate the request on the server
// and the editor's form on the client, so the rules exist in one place.
import { z } from "zod";

// Sanity caps only. The user decides the real size of the plan: how many days (1 to 7)
// and how many exercises in each day.
export const MAX_PLAN_DAYS = 7;
export const MAX_EXERCISES_PER_DAY = 30;

// A weight in kg with at most two decimals, matching the `numeric(_, 2)` database columns.
export const weightSchema = z
  .number()
  .min(0)
  .max(1000)
  .refine((value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6, {
    message: "At most two decimals",
  });

export const MAX_SETS_PER_PLANNED_EXERCISE = 20;

// One planned set: how many reps with how much weight. The weight is null when there is no
// added weight, which the server allows only for a bodyweight exercise.
export const plannedSetInputSchema = z.object({
  reps: z.number().int().min(1).max(100),
  weight: weightSchema.nullable(),
});

// What the client sends for one exercise in a day. Order is the array order, of the
// exercises and of the sets, so there is no number field to keep consistent.
export const plannedExerciseInputSchema = z.object({
  exerciseId: z.uuid(),
  sets: z.array(plannedSetInputSchema).min(1).max(MAX_SETS_PER_PLANNED_EXERCISE),
});

export const planDayInputSchema = z.object({
  name: z.string().trim().min(1).max(50),
  exercises: z.array(plannedExerciseInputSchema).min(1).max(MAX_EXERCISES_PER_DAY),
});

// The body of POST /plans and PUT /plans/:id. Day order is the array order.
export const planInputSchema = z.object({
  name: z.string().trim().min(1).max(80),
  days: z.array(planDayInputSchema).min(1).max(MAX_PLAN_DAYS),
});

export type PlannedSetInput = z.infer<typeof plannedSetInputSchema>;
export type PlannedExerciseInput = z.infer<typeof plannedExerciseInputSchema>;
export type PlanDayInput = z.infer<typeof planDayInputSchema>;
export type PlanInput = z.infer<typeof planInputSchema>;

// What GET /plans/:id returns: the input shape plus ids.
export interface PlannedExercise extends PlannedExerciseInput {
  id: string;
}
export interface PlanDay {
  id: string;
  name: string;
  exercises: PlannedExercise[];
}
export interface Plan {
  id: string;
  name: string;
  days: PlanDay[];
}

// One row of GET /plans (the list), without the days.
export interface PlanSummary {
  id: string;
  name: string;
  dayCount: number;
}
