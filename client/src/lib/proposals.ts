import type { PlannedSetInput } from "@training/shared";

// The query key of the proposals that wait for the user. The Coach screen refreshes them after a
// question, and the list itself reads them.
export const proposalsKey = ["proposals"];

// "80 kg × 5", or "8 reps" with no added weight.
export function describeSet(set: PlannedSetInput) {
  if (set.weight) return `${set.weight} kg × ${set.reps}`;
  return `${set.reps} ${set.reps === 1 ? "rep" : "reps"}`;
}

// "90 kg × 5, 4, 3", or each set in full when the weights are different.
export function describeSetList(sets: PlannedSetInput[]) {
  const sameWeight = sets.every((set) => set.weight === sets[0]?.weight);
  if (!sameWeight || !sets[0]?.weight) return sets.map(describeSet).join(", ");
  return `${sets[0].weight} kg × ${sets.map((set) => set.reps).join(", ")}`;
}
