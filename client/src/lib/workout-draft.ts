import type { Exercise, Plan, PlanDay } from "@training/shared";

// The workout in progress. It lives only on this phone (localStorage) until Finish, so it
// survives closing the app and needs no signal. There is at most one.
export interface WorkoutDraft {
  // The workout's final id, created here so that sending it twice never saves it twice.
  id: string;
  planId: string;
  planName: string;
  dayName: string;
  startedAt: string;
  // A copy of the plan's day, names included: the screen needs no request to show it, and
  // editing the plan in the middle of a workout does not change the workout.
  exercises: WorkoutDraftExercise[];
}

export interface WorkoutDraftExercise {
  exerciseId: string;
  name: string;
  plannedSets: number;
  repMin: number;
  repMax: number;
  workingWeight: number | null;
}

// The number is the version of the shape above. Changing the shape means a new key, so
// new code never reads a draft it does not understand.
const STORAGE_KEY = "workout-draft-1";

export function newWorkoutDraft(plan: Plan, day: PlanDay, library: Exercise[]): WorkoutDraft {
  const names = new Map(library.map((exercise) => [exercise.id, exercise.name]));
  return {
    id: crypto.randomUUID(),
    planId: plan.id,
    planName: plan.name,
    dayName: day.name,
    startedAt: new Date().toISOString(),
    exercises: day.exercises.map((exercise) => ({
      exerciseId: exercise.exerciseId,
      name: names.get(exercise.exerciseId) ?? "Unknown exercise",
      plannedSets: exercise.sets,
      repMin: exercise.repMin,
      repMax: exercise.repMax,
      workingWeight: exercise.workingWeight,
    })),
  };
}

// Null when no workout is in progress, or when the stored text cannot be read.
export function loadWorkoutDraft(): WorkoutDraft | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as WorkoutDraft) : null;
  } catch {
    return null;
  }
}

// Throws if the browser refuses to store (blocked or full storage), so the caller can say so.
export function saveWorkoutDraft(draft: WorkoutDraft): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(draft));
}

export function clearWorkoutDraft(): void {
  localStorage.removeItem(STORAGE_KEY);
}
