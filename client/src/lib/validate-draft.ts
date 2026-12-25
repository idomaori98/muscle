import { type Equipment, planInputSchema, requiresWeight } from "@training/shared";
import { type DraftPlan, toPlanInput } from "./draft-plan.ts";

// The boxes of a set, and the message shown when one is wrong. The messages are written
// here, not taken from zod, because zod's own text ("Too small: expected number to be >=1")
// is not meant for the user. Zod still decides what is valid.
export type SetField = "reps" | "weight";

const MESSAGES: Record<SetField, string> = {
  reps: "Reps: whole number, 1 to 100",
  weight: "Weight: 0 to 1000, up to 2 decimals",
};
const WEIGHT_REQUIRED = "Enter a weight above 0";

// The key of a set's box in the errors object.
export function errorKey(day: number, exercise: number, set: number, field: SetField): string {
  return `${day}.${exercise}.${set}.${field}`;
}

// A weight that was not filled in yet has its own key, so it is shown only after Save and a
// newly added exercise does not start out red.
export function missingKey(day: number, exercise: number, set: number): string {
  return `${day}.${exercise}.${set}.missing`;
}

// Keys of the problems that are not about one exercise field.
export const NAME_KEY = "name";
export const dayNameKey = (dayIndex: number) => `${dayIndex}.name`;
export const dayExercisesKey = (dayIndex: number) => `${dayIndex}.exercises`;

// Set keys have four parts. Those are shown while typing, except the not-yet-filled weight.
export function isLiveErrorKey(key: string): boolean {
  return key.split(".").length === 4 && !key.endsWith(".missing");
}

// Validates the whole draft with the same rules the server uses and returns every problem,
// keyed by `errorKey` and `missingKey` for sets and by the keys above for the rest. The
// editor shows the live ones while typing and the others once the user tries to save, so a
// new, empty plan does not start out covered in errors. `equipmentOf` comes from the
// library; while it is still loading, the weight rule is left to the server.
export function validateDraft(
  draft: DraftPlan,
  equipmentOf: (exerciseId: string) => Equipment | undefined,
): Record<string, string> {
  const errors: Record<string, string> = {};

  draft.days.forEach((day, dayIndex) =>
    day.exercises.forEach((exercise, exerciseIndex) => {
      const equipment = equipmentOf(exercise.exerciseId);
      if (!equipment || !requiresWeight(equipment)) return;
      exercise.sets.forEach((set, setIndex) => {
        if (set.weight.trim() === "") {
          errors[missingKey(dayIndex, exerciseIndex, setIndex)] = WEIGHT_REQUIRED;
        } else if (Number(set.weight.replace(",", ".")) === 0) {
          errors[errorKey(dayIndex, exerciseIndex, setIndex, "weight")] = WEIGHT_REQUIRED;
        }
      });
    }),
  );

  const result = planInputSchema.safeParse(toPlanInput(draft));
  if (result.success) return errors;

  for (const issue of result.error.issues) {
    // Path of a set's box: ["days", day, "exercises", exercise, "sets", set, field].
    const [root, day, list, exercise, sets, set, field] = issue.path;
    if (root === "name") {
      errors[NAME_KEY] ??= "Enter a plan name";
      continue;
    }
    if (root !== "days" || typeof day !== "number") continue;
    if (list === "name") {
      errors[dayNameKey(day)] ??= "Enter a day name";
    } else if (list === "exercises" && exercise === undefined) {
      errors[dayExercisesKey(day)] ??= "Add at least one exercise";
    } else if (typeof exercise === "number" && sets === "sets" && typeof set === "number") {
      if (field !== "reps" && field !== "weight") continue;
      errors[errorKey(day, exercise, set, field)] ??= MESSAGES[field];
    }
  }
  return errors;
}
