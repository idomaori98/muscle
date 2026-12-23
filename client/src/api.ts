import type { Exercise, PlanSummary } from "@training/shared";

// Where the API lives. Set VITE_API_URL to override it (e.g. in production).
export const apiUrl: string = import.meta.env.VITE_API_URL || "http://localhost:3001";

// The whole library is small (about 60 rows), so it is fetched once and filtered
// in the browser (see LibraryScreen).
export async function fetchExercises(): Promise<Exercise[]> {
  const res = await fetch(`${apiUrl}/exercises`);
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  const data: { exercises: Exercise[] } = await res.json();
  return data.exercises;
}

// The user's plans for the Plans screen: id, name and number of days, newest first.
export async function fetchPlans(): Promise<PlanSummary[]> {
  const res = await fetch(`${apiUrl}/plans`);
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  const data: { plans: PlanSummary[] } = await res.json();
  return data.plans;
}
