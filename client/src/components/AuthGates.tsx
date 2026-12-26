import { useQuery } from "@tanstack/react-query";
import { Navigate, Outlet, useLocation } from "react-router";
import { currentUserKey, loadCurrentUser, rememberedUser } from "../lib/current-user.ts";
import BottomNav from "./BottomNav.tsx";
import screen from "./Screen.module.css";
import styles from "../screens/AccountScreen.module.css";

// The remembered user is shown at once and checked with the server in the background. With
// no signal the check fails and the remembered user stays.
export function useUserQuery() {
  return useQuery({
    queryKey: currentUserKey,
    queryFn: loadCurrentUser,
    initialData: rememberedUser,
    // Counts as old from the start, so the server is always asked.
    initialDataUpdatedAt: 0,
    // By default a query waits silently while offline. Here it should fail and say so.
    networkMode: "always",
    retry: 1,
  });
}

// Around the screens that need a login. It keeps the app tidy, and is not the protection of
// the data: that is the server's job, because anyone can call the API without the app.
export function RequireUser() {
  const { data: user, isError, refetch } = useUserQuery();
  const { pathname } = useLocation();

  if (user) {
    return (
      // The key rebuilds the screens for another user, so no state passes between accounts.
      <div key={user.id}>
        <Outlet context={user} />
        <BottomNav />
      </div>
    );
  }
  // `from` brings the user back to the same screen after the login.
  if (user === null) return <Navigate to="/login" replace state={{ from: pathname }} />;
  return (
    <main className={screen.screen}>
      {isError ? (
        <>
          <p>Could not reach the server. Check your connection.</p>
          <button type="button" className={styles.button} onClick={() => refetch()}>
            Retry
          </button>
        </>
      ) : (
        <p className={screen.muted}>Loading…</p>
      )}
    </main>
  );
}

// Around the screens that are open to everyone. No check: they show at once.
export function OpenToAll() {
  return (
    <>
      <Outlet />
      <BottomNav />
    </>
  );
}

// Around login and sign-up. A logged-in user has nothing to do there, and that is also what
// moves the user on after a successful login.
export function GuestOnly() {
  const { data: user } = useUserQuery();
  const { pathname, state } = useLocation();
  const from: string | undefined = state?.from;
  // A new account is first asked about its profile, which leads on to the plans.
  const next = pathname === "/signup" ? "/about-you" : (from ?? "/plans");
  if (user) return <Navigate to={next} replace />;
  // The bottom bar lets a guest go back to the library.
  return (
    <>
      <Outlet />
      <BottomNav />
    </>
  );
}
