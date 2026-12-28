// A change to a plan that the coach proposes and the user approves or rejects.
import type { Equipment } from "./exercise.js";
import type { PlannedSetInput } from "./plan.js";

// What a change to a planned exercise has. A change holds everything the user needs to see, so showing it does not
// need the plan.
interface PlannedExerciseChange {
  // The places in the plan, from 0. They are valid only while the plan is not edited.
  dayIndex: number;
  exerciseIndex: number;
  dayName: string;
  // The exercise that is in the plan now.
  exerciseName: string;
}

// New sets for an exercise that stays in the plan.
export interface SetsChange extends PlannedExerciseChange {
  kind: "sets";
  equipment: Equipment;
  before: PlannedSetInput[];
  after: PlannedSetInput[];
}

// An exercise from the library that the change puts in the plan.
interface NewExercise {
  newExerciseId: string;
  newExerciseName: string;
  // All the sets of the new exercise.
  after: PlannedSetInput[];
  // The user never logged the new exercise, so its weight is a guess and the card says so.
  weightIsEstimate: boolean;
}

// Another exercise in the same place.
export interface ReplaceChange extends PlannedExerciseChange, NewExercise {
  kind: "replace";
}

// One more exercise in a day.
export interface AddChange extends NewExercise {
  kind: "add";
  dayIndex: number;
  dayName: string;
  // How many of the exercises that are in the day now come before it. 0 puts it first.
  position: number;
  // The last of them, for the user to see the place. Null when it comes first.
  afterExerciseName: string | null;
}

// An exercise taken out of its day.
export interface RemoveChange extends PlannedExerciseChange {
  kind: "remove";
}

// What removing exercises leads to, because a day needs at least one exercise and a plan at least
// one day. The server adds these itself, so the user sees and approves exactly what is deleted.
export interface RemoveDayChange {
  kind: "remove-day";
  dayIndex: number;
  dayName: string;
}
export interface RemovePlanChange {
  kind: "remove-plan";
}

export type PlanChange =
  | SetsChange
  | ReplaceChange
  | AddChange
  | RemoveChange
  | RemoveDayChange
  | RemovePlanChange;

// A proposal to change a plan, that waits for the user (GET /proposals).
export interface PlanProposal {
  id: string;
  planId: string;
  planName: string;
  changes: PlanChange[];
  // The coach's explanation.
  reason: string;
  createdAt: string;
}

// An exercise in a whole new plan that the coach proposes.
export interface ProposedExercise {
  exerciseId: string;
  exerciseName: string;
  equipment: Equipment;
  sets: PlannedSetInput[];
  // As in NewExercise.
  weightIsEstimate: boolean;
  // Only when the planned sets are harder than what the user did lately: the sets of the best recent
  // workout, so that the card can warn and show them. Otherwise null.
  heavierThan: PlannedSetInput[] | null;
}

// A whole new plan that the coach proposes. It becomes a plan only when the user approves it.
export interface ProposedPlan {
  name: string;
  days: { name: string; exercises: ProposedExercise[] }[];
  // The coach's explanation.
  reason: string;
}

// A new plan that waits for the user (GET /proposals). There is at most one.
export interface NewPlanProposal {
  id: string;
  plan: ProposedPlan;
  createdAt: string;
}
