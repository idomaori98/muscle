import { requiresWeight } from "@training/shared";
import { getExerciseEquipment } from "./plan-store.js";

// Checks the exercises of a plan or a workout against the library. `weights` are the ones
// given for that exercise: its working weight in a plan, or the weight of each set.
// Returns the body of a 400 reply, or null when everything is fine.
export async function checkExercises(
  items: { exerciseId: string; weights: (number | null)[] }[],
): Promise<{ error: string; exerciseIds: string[] } | null> {
  const equipment = await getExerciseEquipment(items.map((item) => item.exerciseId));

  const unknown = items.filter((item) => !equipment.has(item.exerciseId));
  if (unknown.length > 0) return reply("Unknown exercise ids", unknown);

  const unweighted = items.filter(
    (item) =>
      requiresWeight(equipment.get(item.exerciseId)!) &&
      item.weights.some((weight) => weight === null || weight === 0),
  );
  if (unweighted.length > 0) return reply("Weight is required", unweighted);

  return null;
}

function reply(error: string, items: { exerciseId: string }[]) {
  return { error, exerciseIds: [...new Set(items.map((item) => item.exerciseId))] };
}
