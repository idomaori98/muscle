// A change to a plan that the coach proposes and the user approves or rejects.
import type { Equipment } from "./exercise.js";
import type { PlannedSetInput } from "./plan.js";

// New sets for one exercise that is already in the plan. It holds everything the user needs to
// see, with the sets as they were, so showing it does not need the plan. `kind` leaves room for
// other changes, such as replacing the exercise.
export interface SetsChange {
  kind: "sets";
  // The places in the plan, from 0. They are valid only while the plan is not edited.
  dayIndex: number;
  exerciseIndex: number;
  dayName: string;
  exerciseName: string;
  equipment: Equipment;
  before: PlannedSetInput[];
  after: PlannedSetInput[];
}

export type PlanChange = SetsChange;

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
