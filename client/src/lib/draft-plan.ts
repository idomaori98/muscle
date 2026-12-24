import type { Plan, PlannedExerciseInput } from "@training/shared";

// The plan while it is being edited. Same shape as the API's input, except each day
// has a `key`: a client-only id that keeps React's list stable when days are moved or
// deleted. The key is never sent to the server.
export interface DraftDay {
  key: string;
  name: string;
  exercises: PlannedExerciseInput[];
}

export interface DraftPlan {
  name: string;
  days: DraftDay[];
}

// Starting values for an exercise just added to a day. They are ordinary defaults for a
// lifter (3 sets of 8-12, a 2.5 kg step); the weight stays empty until the first workout.
// The editor lets the user change all of them (step 8d).
export function newPlannedExercise(exerciseId: string): PlannedExerciseInput {
  return { exerciseId, sets: 3, repMin: 8, repMax: 12, workingWeight: null, weightStep: 2.5 };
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
      exercises: day.exercises.map(({ id: _id, ...exercise }) => exercise),
    })),
  };
}
