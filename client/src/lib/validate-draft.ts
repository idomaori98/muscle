import { planInputSchema } from "@training/shared";
import { type DraftPlan, toPlanInput } from "./draft-plan.ts";

// The fields of an exercise the user types into, and the message shown when one is wrong.
// The messages are written here, not taken from zod, because zod's own text ("Too small:
// expected number to be >=1") is not meant for the user. Zod still decides what is valid.
export const EXERCISE_FIELDS = ["sets", "repMin", "repMax", "workingWeight", "weightStep"] as const;
export type ExerciseField = (typeof EXERCISE_FIELDS)[number];

const MESSAGES: Record<ExerciseField, string> = {
  sets: "Whole number, 1 to 20",
  repMin: "Whole number, 1 to 100",
  repMax: "Whole number, 1 to 100",
  workingWeight: "0 to 1000, up to 2 decimals",
  weightStep: "Above 0, up to 2 decimals",
};

// The key of an exercise field in the errors object.
export function errorKey(dayIndex: number, exerciseIndex: number, field: ExerciseField): string {
  return `${dayIndex}.${exerciseIndex}.${field}`;
}

// Validates the whole draft with the same schema the server uses, and returns the
// problems of the exercise fields (other problems, such as an empty plan name, are
// reported when saving). The keys are made by `errorKey`.
export function validateExerciseFields(draft: DraftPlan): Record<string, string> {
  const result = planInputSchema.safeParse(toPlanInput(draft));
  const errors: Record<string, string> = {};
  if (result.success) return errors;

  for (const issue of result.error.issues) {
    // Path of an exercise field: ["days", dayIndex, "exercises", exerciseIndex, field].
    const [root, day, list, exercise, field] = issue.path;
    if (root !== "days" || list !== "exercises") continue;
    if (typeof day !== "number" || typeof exercise !== "number") continue;
    if (!EXERCISE_FIELDS.includes(field as ExerciseField)) continue;

    const key = errorKey(day, exercise, field as ExerciseField);
    // The reps-range rule (min above max) is the one custom check on `repMin`, and it has
    // its own message; every other problem uses the field's message.
    const isRange = field === "repMin" && issue.code === "custom";
    errors[key] ??= isRange ? "Min must not exceed max" : MESSAGES[field as ExerciseField];
  }
  return errors;
}
