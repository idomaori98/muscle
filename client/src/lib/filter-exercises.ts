import type { Equipment, Exercise, Muscle } from "@training/shared";

// The library's search and filters as one pure function, shared by the Library screen
// and the plan editor's exercise picker. A `null` filter means "All".
export function filterExercises(
  exercises: readonly Exercise[],
  filters: { muscle: Muscle | null; equipment: Equipment | null; q: string },
): Exercise[] {
  const needle = filters.q.trim().toLowerCase();
  return exercises.filter(
    (exercise) =>
      (!filters.muscle || exercise.primaryMuscle === filters.muscle) &&
      (!filters.equipment || exercise.equipment === filters.equipment) &&
      (!needle || exercise.name.toLowerCase().includes(needle)),
  );
}
