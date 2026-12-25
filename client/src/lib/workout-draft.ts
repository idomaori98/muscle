import {
  type Exercise,
  type LastSets,
  type Plan,
  type PlanDay,
  type PlannedSetInput,
  requiresWeight,
  type WorkoutInput,
  type WorkoutSetInput,
  workoutSetInputSchema,
} from "@training/shared";
import { parseNumber } from "./parse-number.ts";

// The workout in progress. It lives only on this phone (localStorage) until Finish, so it
// survives closing the app and needs no signal. There is at most one for each user.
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
  plannedSets: PlannedSetInput[];
  // From the library: a weight above 0 is needed, as in the plan editor.
  weightRequired: boolean;
  // What was done last time; empty when the exercise was never done.
  lastSets: WorkoutSetInput[];
  sets: WorkoutDraftSet[];
}

export interface WorkoutDraftSet {
  // Keeps React's list stable when a set is removed. Never sent to the server.
  key: string;
  // The text in the boxes, as in the plan editor. Empty means "the same as the grey number".
  weight: string;
  reps: string;
  // The grey numbers, which are saved for a box left empty. Null when there is nothing to
  // repeat, and then the user has to type a number.
  greyWeight: number | null;
  greyReps: number | null;
}

// The number is the version of the shape above. Changing the shape means a new key, so
// new code never reads a draft it does not understand.
const STORAGE_KEY = "workout-draft-3";

// A set's grey numbers come from the same set last time. With more sets than last time,
// the extra ones repeat its last set. The first time, they come from the plan's sets in the
// same way; on a bodyweight exercise no planned weight means 0.
function newSet(exercise: Omit<WorkoutDraftExercise, "sets">, index: number): WorkoutDraftSet {
  const last = exercise.lastSets[index] ?? exercise.lastSets.at(-1);
  // A day always has planned sets for its exercises.
  const planned = exercise.plannedSets[index] ?? exercise.plannedSets.at(-1)!;
  return {
    key: crypto.randomUUID(),
    weight: "",
    reps: "",
    greyWeight: last ? last.weight : (planned.weight ?? (exercise.weightRequired ? null : 0)),
    greyReps: last ? last.reps : planned.reps,
  };
}

export function addSet(exercise: WorkoutDraftExercise): WorkoutDraftExercise {
  return { ...exercise, sets: [...exercise.sets, newSet(exercise, exercise.sets.length)] };
}

export function newWorkoutDraft(
  plan: Plan,
  day: PlanDay,
  library: Exercise[],
  lastSets: LastSets[],
): WorkoutDraft {
  const byId = new Map(library.map((exercise) => [exercise.id, exercise]));
  // An exercise that is twice in the day takes its items in order: the first place gets the
  // first item. With fewer items than places, the last item is used again.
  const taken = new Map<string, number>();
  return {
    id: crypto.randomUUID(),
    planId: plan.id,
    planName: plan.name,
    dayName: day.name,
    startedAt: new Date().toISOString(),
    exercises: day.exercises.map((planned) => {
      const items = lastSets.filter((item) => item.exerciseId === planned.exerciseId);
      const place = taken.get(planned.exerciseId) ?? 0;
      taken.set(planned.exerciseId, place + 1);
      const info = byId.get(planned.exerciseId);
      const exercise = {
        exerciseId: planned.exerciseId,
        name: info?.name ?? "Unknown exercise",
        plannedSets: planned.sets,
        weightRequired: info ? requiresWeight(info.equipment) : false,
        lastSets: (items[place] ?? items.at(-1))?.sets ?? [],
      };
      return {
        ...exercise,
        sets: Array.from({ length: planned.sets.length }, (_, index) => newSet(exercise, index)),
      };
    }),
  };
}

// The number that will be saved for a box: what was typed, or else the grey number.
// NaN when there is neither, or when the text is not a number.
function resolve(text: string, grey: number | null): number {
  return text.trim() === "" ? (grey ?? Number.NaN) : parseNumber(text);
}

// What is wrong with a box, if anything. "missing" is an empty box with nothing to repeat,
// which is only a problem once the user wants to finish.
export function boxProblem(
  set: WorkoutDraftSet,
  field: "weight" | "reps",
  weightRequired: boolean,
): "missing" | "invalid" | null {
  const grey = field === "weight" ? set.greyWeight : set.greyReps;
  if (set[field].trim() === "" && grey === null) return "missing";
  const value = resolve(set[field], grey);
  if (field === "weight" && weightRequired && value === 0) return "invalid";
  return workoutSetInputSchema.shape[field].safeParse(value).success ? null : "invalid";
}

export function isReadyToFinish(draft: WorkoutDraft): boolean {
  const sets = draft.exercises.flatMap((exercise) =>
    exercise.sets.map((set) => ({ set, required: exercise.weightRequired })),
  );
  return (
    sets.length > 0 &&
    sets.every(
      ({ set, required }) =>
        !boxProblem(set, "weight", required) && !boxProblem(set, "reps", required),
    )
  );
}

// The draft as the API's input shape. Exercises left with no sets were skipped, so they
// are not sent.
export function toWorkoutInput(
  draft: WorkoutDraft,
  finishedAt: string,
  useNextTime: boolean,
): WorkoutInput {
  return {
    id: draft.id,
    planId: draft.planId,
    planName: draft.planName,
    dayName: draft.dayName,
    startedAt: draft.startedAt,
    finishedAt,
    useNextTime,
    exercises: draft.exercises
      .filter((exercise) => exercise.sets.length > 0)
      .map((exercise) => ({
        exerciseId: exercise.exerciseId,
        sets: exercise.sets.map((set) => ({
          weight: resolve(set.weight, set.greyWeight),
          reps: resolve(set.reps, set.greyReps),
        })),
      })),
  };
}

// One draft per user, so on a shared phone nobody sees or saves someone else's workout, and
// a logout deletes nothing.
function storageKey(userId: string): string {
  return `${STORAGE_KEY}:${userId}`;
}

// Null when no workout is in progress, or when the stored text cannot be read.
export function loadWorkoutDraft(userId: string): WorkoutDraft | null {
  try {
    // A workout started before accounts existed has no user in its key. It goes to the
    // first user who opens the app on this phone.
    const unowned = localStorage.getItem(STORAGE_KEY);
    if (unowned && !localStorage.getItem(storageKey(userId))) {
      localStorage.setItem(storageKey(userId), unowned);
      localStorage.removeItem(STORAGE_KEY);
    }
    const stored = localStorage.getItem(storageKey(userId));
    return stored ? (JSON.parse(stored) as WorkoutDraft) : null;
  } catch {
    return null;
  }
}

// Throws if the browser refuses to store (blocked or full storage), so the caller can say so.
export function saveWorkoutDraft(userId: string, draft: WorkoutDraft): void {
  localStorage.setItem(storageKey(userId), JSON.stringify(draft));
}

export function clearWorkoutDraft(userId: string): void {
  localStorage.removeItem(storageKey(userId));
}
