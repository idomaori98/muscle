// A change to a plan that the coach proposes and the user approves or rejects.
import type { Equipment } from "./exercise.js";
import type { PlannedSetInput } from "./plan.js";

// What every change has. A change holds everything the user needs to see, so showing it does not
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

// Another exercise from the library in the same place.
export interface ReplaceChange extends PlannedExerciseChange {
  kind: "replace";
  newExerciseId: string;
  newExerciseName: string;
  // All the sets of the new exercise.
  after: PlannedSetInput[];
  // The user never logged the new exercise, so its weight is a guess and the card says so.
  weightIsEstimate: boolean;
}

export type PlanChange = SetsChange | ReplaceChange;

// A proposal that waits for the user (GET /proposals).
export interface PlanProposal {
  id: string;
  planId: string;
  planName: string;
  changes: PlanChange[];
  // The coach's explanation.
  reason: string;
  createdAt: string;
}
