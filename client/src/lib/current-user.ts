import type { AuthUser } from "@training/shared";
import type { QueryClient } from "@tanstack/react-query";

export const currentUserKey = ["current-user"];

// Call after a login, a sign-up or a logout. The cache holds the previous user's plans and
// workouts, so everything is dropped except the exercise library, which all users share.
export async function changeCurrentUser(queryClient: QueryClient, user: AuthUser | null) {
  // A "who is logged in" request sent before the change must not overwrite the new answer.
  await queryClient.cancelQueries({ queryKey: currentUserKey });
  queryClient.removeQueries({
    predicate: ({ queryKey }) => queryKey[0] !== "exercises" && queryKey[0] !== currentUserKey[0],
  });
  queryClient.setQueryData(currentUserKey, user);
}
