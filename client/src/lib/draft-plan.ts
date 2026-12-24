import type { Plan, PlanInput } from "@training/shared";

// The plan while it is being edited. Same shape as the API's input, with two differences:
// - each day has a `key`, a client-only id that keeps React's list stable when days are
//   deleted. It is never sent to the server.
// - the numbers of an exercise are kept as the text in the input boxes. A number input
//   must be able to hold "" or "2." while the user types, which a number cannot.
//   `toPlanInput` converts the text to numbers (for validation now, and for saving).
export interface DraftExercise {
  exerciseId: string;
  sets: string;
  repMin: string;
  repMax: string;
  // Empty text means "no weight yet" (null).
  workingWeight: string;
  weightStep: string;
}

export interface DraftDay {
  key: string;
  name: string;
  exercises: DraftExercise[];
}

export interface DraftPlan {
  name: string;
  days: DraftDay[];
}

// Starting values for an exercise just added to a day. They are ordinary defaults for a
// lifter (3 sets of 8-12, a 2.5 kg step); the weight stays empty until the first workout.
// The user can change all of them in the editor.
export function newDraftExercise(exerciseId: string): DraftExercise {
  return { exerciseId, sets: "3", repMin: "8", repMax: "12", workingWeight: "", weightStep: "2.5" };
}

// Text from an input box to a number. A comma is accepted as the decimal mark (many
// phone keyboards show one). Empty or unreadable text becomes NaN, which fails validation.
function parseNumber(text: string): number {
  const clean = text.trim().replace(",", ".");
  return clean === "" ? Number.NaN : Number(clean);
}

// The draft as the API's input shape, ready to validate with the shared zod schema.
export function toPlanInput(draft: DraftPlan): PlanInput {
  return {
    name: draft.name,
    days: draft.days.map((day) => ({
      name: day.name,
      exercises: day.exercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        sets: parseNumber(exercise.sets),
        repMin: parseNumber(exercise.repMin),
        repMax: parseNumber(exercise.repMax),
        workingWeight: exercise.workingWeight.trim() === "" ? null : parseNumber(exercise.workingWeight),
        weightStep: parseNumber(exercise.weightStep),
      })),
    })),
  };
}

export function newDraftDay(name: string): DraftDay {
  return { key: crypto.randomUUID(), name, exercises: [] };
}

// A new plan starts with one empty day, since a plan needs at least one.
export function emptyDraft(): DraftPlan {
  return { name: "", days: [newDraftDay("Day 1")] };
}

export function draftFromPlan(plan: Plan): DraftPlan {
  return {
    name: plan.name,
    days: plan.days.map((day) => ({
      key: day.id,
      name: day.name,
      exercises: day.exercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        sets: String(exercise.sets),
        repMin: String(exercise.repMin),
        repMax: String(exercise.repMax),
        workingWeight: exercise.workingWeight === null ? "" : String(exercise.workingWeight),
        weightStep: String(exercise.weightStep),
      })),
    })),
  };
}
