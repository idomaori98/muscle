import type { Exercise, Plan, PlanInput, PlanSummary } from "@training/shared";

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

// The user's plans for the Plans screen: id, name, number of days and
// whether it is the active one, newest first.
export async function fetchPlans(): Promise<PlanSummary[]> {
  const res = await fetch(`${apiUrl}/plans`);
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  const data: { plans: PlanSummary[] } = await res.json();
  return data.plans;
}

// Chooses the plan that "today's workout" follows. The server keeps only one, so the
// previous active plan stops being active by itself.
export async function setActivePlan(planId: string): Promise<void> {
  const res = await fetch(`${apiUrl}/active-plan`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ planId }),
  });
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
}

// One whole plan for the editor. A missing plan (404) is reported as `null`, so the
// screen can say "not found" instead of showing a generic error.
export async function fetchPlan(id: string): Promise<Plan | null> {
  const res = await fetch(`${apiUrl}/plans/${id}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  const data: { plan: Plan } = await res.json();
  return data.plan;
}

// Saves a whole plan: POST /plans for a new one, PUT /plans/:id to replace an existing
// one (the server replaces the days and exercises in one transaction).
export async function savePlan(id: string | undefined, input: PlanInput): Promise<Plan> {
  const res = await fetch(id ? `${apiUrl}/plans/${id}` : `${apiUrl}/plans`, {
    method: id ? "PUT" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error(`Request failed with status ${res.status}`);
  }
  const data: { plan: Plan } = await res.json();
  return data.plan;
}
