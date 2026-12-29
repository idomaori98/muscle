import type {
  AuthUser,
  CoachConversation,
  CoachReply,
  Exercise,
  ExerciseSession,
  LastSets,
  LoginInput,
  MemoryChange,
  NewPlanProposal,
  Plan,
  PlanInput,
  PlanProposal,
  PlanSummary,
  Profile,
  SignupInput,
  Workout,
  WorkoutInput,
  WorkoutSummary,
} from "@training/shared";

// The API is called on the client's own site, so the browser treats the login cookie as
// first-party and sends it. The requests are forwarded to the real API by `vite.config.ts`
// in development and by `vercel.json` in production.
const apiUrl = "/api";

// The server does not know who is asking: the login has expired. `main.tsx` handles it for
// every request in one place.
export class UnauthorizedError extends Error {}

function requestError(res: Response): Error {
  const message = `Request failed with status ${res.status}`;
  return res.status === 401 ? new UnauthorizedError(message) : new Error(message);
}

// The whole library is small (about 60 rows), so it is fetched once and filtered
// in the browser (see LibraryScreen).
export async function fetchExercises(): Promise<Exercise[]> {
  const res = await fetch(`${apiUrl}/exercises`);
  if (!res.ok) {
    throw requestError(res);
  }
  const data: { exercises: Exercise[] } = await res.json();
  return data.exercises;
}

// The user's plans for the Plans screen: id, name and number of days, newest first.
export async function fetchPlans(): Promise<PlanSummary[]> {
  const res = await fetch(`${apiUrl}/plans`);
  if (!res.ok) {
    throw requestError(res);
  }
  const data: { plans: PlanSummary[] } = await res.json();
  return data.plans;
}

// One whole plan for the editor. A missing plan (404) is reported as `null`, so the
// screen can say "not found" instead of showing a generic error.
export async function fetchPlan(id: string): Promise<Plan | null> {
  const res = await fetch(`${apiUrl}/plans/${id}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw requestError(res);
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
    throw requestError(res);
  }
  const data: { plan: Plan } = await res.json();
  return data.plan;
}

// Deletes a plan. A plan that is already gone (404) counts as deleted, so a retry after a
// lost reply succeeds.
export async function deletePlan(id: string): Promise<void> {
  const res = await fetch(`${apiUrl}/plans/${id}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    throw requestError(res);
  }
}

// What the user did the last time they did each of these exercises. An exercise that was
// never done is missing from the result.
export async function fetchLastSets(exerciseIds: string[]): Promise<LastSets[]> {
  const ids = [...new Set(exerciseIds)].join(",");
  const res = await fetch(`${apiUrl}/workouts/last-sets?exerciseIds=${ids}`);
  if (!res.ok) {
    throw requestError(res);
  }
  const data: { lastSets: LastSets[] } = await res.json();
  return data.lastSets;
}

// Saves a finished workout. Safe to call again with the same workout: the server keeps one
// per id. The time limit turns a very weak connection into an error the user can retry.
export async function saveWorkout(input: WorkoutInput): Promise<void> {
  const res = await fetch(`${apiUrl}/workouts`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    throw requestError(res);
  }
}

// The saved workouts for the history list, newest first.
export async function fetchWorkouts(): Promise<WorkoutSummary[]> {
  const res = await fetch(`${apiUrl}/workouts`);
  if (!res.ok) {
    throw requestError(res);
  }
  const data: { workouts: WorkoutSummary[] } = await res.json();
  return data.workouts;
}

// One saved workout for the details screen. A missing workout (404) is `null`.
export async function fetchWorkout(id: string): Promise<Workout | null> {
  const res = await fetch(`${apiUrl}/workouts/${id}`);
  if (res.status === 404) return null;
  if (!res.ok) {
    throw requestError(res);
  }
  const data: { workout: Workout } = await res.json();
  return data.workout;
}

// Deletes a saved workout. One that is already gone (404) counts as deleted, as for a plan.
export async function deleteWorkout(id: string): Promise<void> {
  const res = await fetch(`${apiUrl}/workouts/${id}`, { method: "DELETE" });
  if (!res.ok && res.status !== 404) {
    throw requestError(res);
  }
}

// Every workout that included one exercise, oldest first, for its chart.
export async function fetchExerciseHistory(exerciseId: string): Promise<ExerciseSession[]> {
  const res = await fetch(`${apiUrl}/workouts/exercise-history/${exerciseId}`);
  if (!res.ok) {
    throw requestError(res);
  }
  const data: { sessions: ExerciseSession[] } = await res.json();
  return data.sessions;
}

// The logged-in user, or `null` when nobody is logged in (401), which is not an error.
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  const res = await fetch(`${apiUrl}/auth/me`);
  if (res.status === 401) return null;
  if (!res.ok) {
    throw requestError(res);
  }
  const data: { user: AuthUser } = await res.json();
  return data.user;
}

// What a login or sign-up can answer. A wrong password or a taken email is an expected
// answer that the form explains, so it is returned and not thrown.
export type AuthResult = { user: AuthUser } | { refused: "wrong-credentials" | "email-taken" };

async function sendCredentials(path: string, input: LoginInput | SignupInput): Promise<AuthResult> {
  const res = await fetch(`${apiUrl}/auth/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 401) return { refused: "wrong-credentials" };
  if (res.status === 409) return { refused: "email-taken" };
  if (!res.ok) {
    throw requestError(res);
  }
  // The token is not here: it is in an httpOnly cookie that only the browser handles.
  return await res.json();
}

export function logIn(input: LoginInput): Promise<AuthResult> {
  return sendCredentials("login", input);
}

// Creates the account and logs in.
export function signUp(input: SignupInput): Promise<AuthResult> {
  return sendCredentials("signup", input);
}

// Only the server can remove the cookie, because JavaScript cannot touch it.
export async function logOut(): Promise<void> {
  const res = await fetch(`${apiUrl}/auth/logout`, { method: "POST" });
  if (!res.ok) {
    throw requestError(res);
  }
}

// The logged-in user's profile. A field that was never filled in is null.
export async function fetchProfile(): Promise<Profile> {
  const res = await fetch(`${apiUrl}/profile`);
  if (!res.ok) {
    throw requestError(res);
  }
  const data: { profile: Profile } = await res.json();
  return data.profile;
}

// Replaces the whole profile, so all three fields are always sent.
export async function saveProfile(profile: Profile): Promise<Profile> {
  const res = await fetch(`${apiUrl}/profile`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(profile),
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    throw requestError(res);
  }
  const data: { profile: Profile } = await res.json();
  return data.profile;
}

// What the coach can answer. Reaching the daily limit is an expected answer that the screen
// explains, so it is returned and not thrown.
export type CoachResult = CoachReply | { refused: "daily-limit" };

// One question to the coach. The time limit is longer than the server's own limit on a question
// (30 seconds), so the server normally answers first.
export async function askCoach(question: string): Promise<CoachResult> {
  const res = await fetch(`${apiUrl}/coach/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
    signal: AbortSignal.timeout(40_000),
  });
  if (res.status === 429) return { refused: "daily-limit" };
  if (!res.ok) {
    throw requestError(res);
  }
  return await res.json();
}

// The current conversation with the coach, oldest first.
export async function fetchConversation(): Promise<CoachConversation> {
  const res = await fetch(`${apiUrl}/coach/conversation`);
  if (!res.ok) {
    throw requestError(res);
  }
  return await res.json();
}

// "New chat": the next question starts another conversation.
export async function endConversation(): Promise<void> {
  const res = await fetch(`${apiUrl}/coach/conversation/end`, {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    throw requestError(res);
  }
}

// Takes back one change that the coach made in its memory. When a later question changed the same fact (409), nothing is
// undone, and the screen explains it.
export async function undoMemoryChange({
  id,
  kind,
}: Pick<MemoryChange, "id" | "kind">): Promise<"undone" | "changed-since"> {
  const res = await fetch(`${apiUrl}/coach/memories/${id}/undo`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind }),
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 409) return "changed-since";
  if (!res.ok) {
    throw requestError(res);
  }
  return "undone";
}

// What the coach proposed and waits for the user.
export interface WaitingProposals {
  // Changes to plans, newest first.
  proposals: PlanProposal[];
  // A whole new plan.
  newPlan: NewPlanProposal | null;
}

export async function fetchProposals(): Promise<WaitingProposals> {
  const res = await fetch(`${apiUrl}/proposals`);
  if (!res.ok) {
    throw requestError(res);
  }
  return await res.json();
}

export type Decision = "approve" | "reject";

// Approves or rejects a proposal. Only its id is sent: the server has the changes or the plan. One that no
// longer fits (409: the plan was edited, or it was decided on another device) or is gone (404) is an
// expected answer that the screen explains.
export async function decideProposal(
  id: string,
  decision: Decision,
): Promise<{ createdPlanId: string | null } | "out-of-date"> {
  const res = await fetch(`${apiUrl}/proposals/${id}/${decision}`, {
    method: "POST",
    signal: AbortSignal.timeout(20_000),
  });
  if (res.status === 409 || res.status === 404) return "out-of-date";
  if (!res.ok) {
    throw requestError(res);
  }
  // Only approving a new plan has a body. Everything else is 204, with nothing to read.
  if (res.status === 204) return { createdPlanId: null };
  const { planId }: { planId: string } = await res.json();
  return { createdPlanId: planId };
}
