// What an exercise's chart plots: one number per workout, computed from that workout's sets.
import type { ExerciseSession, WorkoutSetInput } from "@training/shared";

export interface Metric {
  label: string;
  unit: string;
  value: (sets: WorkoutSetInput[]) => number;
}

const heaviest = (sets: WorkoutSetInput[]) => Math.max(...sets.map((set) => set.weight));

// The Epley estimate of a one-rep max, taken from the best set, with one decimal.
const oneRepMax = (sets: WorkoutSetInput[]) =>
  Math.round(Math.max(...sets.map((set) => set.weight * (1 + set.reps / 30))) * 10) / 10;

const mostReps = (sets: WorkoutSetInput[]) => Math.max(...sets.map((set) => set.reps));

const REPS: Metric = { label: "Most reps", unit: "reps", value: mostReps };

// The metrics that make sense for this exercise; the screen shows a toggle if there are two.
// On a bodyweight exercise the weight is only what was added, so a one-rep max computed from
// it would be wrong: it shows the added weight, and reps.
export function exerciseMetrics(sessions: ExerciseSession[], bodyweight: boolean): Metric[] {
  const weighted = sessions.some((session) => heaviest(session.sets) > 0);
  if (!weighted) return [REPS];
  if (bodyweight) return [{ label: "Added weight", unit: "kg", value: heaviest }, REPS];
  return [
    { label: "Heaviest weight", unit: "kg", value: heaviest },
    { label: "Estimated 1RM", unit: "kg", value: oneRepMax },
  ];
}
