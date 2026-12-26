import type { Exercise, Plan, PlanInput, ReadyPlan } from "@training/shared";
import { parseNumber } from "./parse-number.ts";

// The plan while it is being edited. Same shape as the API's input, with two differences:
// - each day has a `key`, a client-only id that keeps React's list stable when days are
//   deleted. It is never sent to the server.
// - the numbers of a set are kept as the text in the input boxes. A number input must be
//   able to hold "" or "2." while the user types, which a number cannot.
//   `toPlanInput` converts the text to numbers (for validation now, and for saving).
export interface DraftSet {
  reps: string;
  // Empty text means no added weight (null).
  weight: string;
}

export interface DraftExercise {
  exerciseId: string;
  sets: DraftSet[];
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

// Starting values for an exercise just added to a day: 3 sets of 8. The weights stay empty,
// and the user can change everything in the editor.
export function newDraftExercise(exerciseId: string): DraftExercise {
  return { exerciseId, sets: Array.from({ length: 3 }, () => ({ reps: "8", weight: "" })) };
}

// The draft as the API's input shape, ready to validate with the shared zod schema.
export function toPlanInput(draft: DraftPlan): PlanInput {
  return {
    name: draft.name,
    days: draft.days.map((day) => ({
      name: day.name,
      exercises: day.exercises.map((exercise) => ({
        exerciseId: exercise.exerciseId,
        sets: exercise.sets.map((set) => ({
          reps: parseNumber(set.reps),
          weight: set.weight.trim() === "" ? null : parseNumber(set.weight),
        })),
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
        sets: exercise.sets.map((set) => ({
          reps: String(set.reps),
          weight: set.weight === null ? "" : String(set.weight),
        })),
      })),
    })),
  };
}

// A copy of a ready-made plan, as a new plan that is not saved yet. The weights start empty,
// because each person has their own. An exercise that is not in the library is left out.
export function draftFromReadyPlan(plan: ReadyPlan, library: Exercise[]): DraftPlan {
  return {
    name: plan.name,
    days: plan.days.map((day) => ({
      ...newDraftDay(day.name),
      exercises: day.exercises.flatMap(({ slug, sets, reps }) => {
        const exercise = library.find((item) => item.slug === slug);
        if (!exercise) return [];
        return {
          exerciseId: exercise.id,
          sets: Array.from({ length: sets }, () => ({ reps: String(reps), weight: "" })),
        };
      }),
    })),
  };
}
