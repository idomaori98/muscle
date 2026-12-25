import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { fetchCurrentUser, logOut } from "../api.ts";
import screen from "../components/Screen.module.css";
import { changeCurrentUser, currentUserKey } from "../lib/current-user.ts";
import styles from "./AccountScreen.module.css";

// /account: who is logged in, with a logout button, or the way to log in.
function AccountScreen() {
  const queryClient = useQueryClient();
  const { data: user, isPending, isError, refetch } = useQuery({
    queryKey: currentUserKey,
    queryFn: fetchCurrentUser,
    retry: 1,
  });

  const logout = useMutation({
    // By default a mutation waits silently while offline. A logout should not run later.
    networkMode: "always",
    mutationFn: logOut,
    onSuccess: () => changeCurrentUser(queryClient, null),
  });

  return (
    <main className={screen.screen}>
      <Link to="/plans" className={styles.back}>
        ← Plans
      </Link>
      <h1>Account</h1>

      {isPending && <p className={screen.muted}>Loading…</p>}

      {isError && (
        <div>
          <p>Could not load your account.</p>
          <button type="button" className={styles.button} onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}

      {user === null && (
        <>
          <p className={screen.muted}>You are not logged in.</p>
          <div className={styles.actions}>
            <Link to="/login" className={styles.button}>
              Log in
            </Link>
            <Link to="/signup" className={styles.button}>
              Create account
            </Link>
          </div>
        </>
      )}

      {user && (
        <>
          <p className={styles.email}>
            <span className={screen.muted}>Logged in as</span> {user.email}
          </p>
          {logout.isError && (
            <p role="alert">Could not log out. Check your connection and try again.</p>
          )}
          <button
            type="button"
            className={styles.button}
            disabled={logout.isPending}
            onClick={() => logout.mutate()}
          >
            {logout.isPending ? "Logging out…" : "Log out"}
          </button>
        </>
      )}
    </main>
  );
}

export default AccountScreen;
