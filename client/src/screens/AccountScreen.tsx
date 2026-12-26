import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { logOut } from "../api.ts";
import ProfileSection from "../components/ProfileSection.tsx";
import screen from "../components/Screen.module.css";
import { changeCurrentUser, useCurrentUser } from "../lib/current-user.ts";
import styles from "./AccountScreen.module.css";

// /account: who is logged in, the profile, and the logout button.
function AccountScreen() {
  const user = useCurrentUser();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const logout = useMutation({
    // By default a mutation waits silently while offline. A logout should not run later.
    networkMode: "always",
    mutationFn: logOut,
    onSuccess: async () => {
      // So that the next login opens the plans, and not this screen.
      navigate("/plans", { replace: true });
      // With no user, RequireUser moves to the login screen.
      await changeCurrentUser(queryClient, null);
    },
  });

  return (
    <main className={screen.screen}>
      <Link to="/plans" className={styles.back}>
        ← Plans
      </Link>
      <h1>Account</h1>
      <p className={styles.email}>
        <span className={screen.muted}>Logged in as</span> {user.email}
      </p>
      <h2>Profile</h2>
      <ProfileSection />
      <hr className={styles.divider} />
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
    </main>
  );
}

export default AccountScreen;
