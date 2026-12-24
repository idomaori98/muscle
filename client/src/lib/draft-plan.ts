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
