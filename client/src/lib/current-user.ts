import type { AuthUser } from "@training/shared";
import type { QueryClient } from "@tanstack/react-query";
import { useOutletContext } from "react-router";
import { fetchCurrentUser } from "../api.ts";

export const currentUserKey = ["current-user"];

// The last user the server confirmed, kept on the phone so that the app can open, and a
// workout can continue, with no signal. It is only an id and an email. It proves nothing to
// the server, which checks the login cookie on its own.
const STORAGE_KEY = "current-user";

function rememberUser(user: AuthUser | null): void {
  try {
    if (user) localStorage.setItem(STORAGE_KEY, JSON.stringify(user));
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Blocked or full storage: the app still works, only not when opened with no signal.
  }
}

export function rememberedUser(): AuthUser | undefined {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored ? (JSON.parse(stored) as AuthUser) : undefined;
  } catch {
    return undefined;
  }
}

// Asks the server who is logged in. With no answer it throws and the remembered user stays.
// "Nobody" is an answer: the login has expired.
export async function loadCurrentUser(): Promise<AuthUser | null> {
  const user = await fetchCurrentUser();
  rememberUser(user);
  return user;
}

// Call after a login, a sign-up or a logout. The cache holds the previous user's plans and
// workouts, so everything is dropped except the exercise library, which all users share.
export async function changeCurrentUser(queryClient: QueryClient, user: AuthUser | null) {
  // A "who is logged in" request sent before the change must not overwrite the new answer.
  await queryClient.cancelQueries({ queryKey: currentUserKey });
  queryClient.removeQueries({
    predicate: ({ queryKey }) => queryKey[0] !== "exercises" && queryKey[0] !== currentUserKey[0],
  });
  rememberUser(user);
  queryClient.setQueryData(currentUserKey, user);
}

// The logged-in user, for the screens inside RequireUser. There is always one there.
export function useCurrentUser(): AuthUser {
  return useOutletContext<AuthUser>();
}
