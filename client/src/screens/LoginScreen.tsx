import { Link, useLocation } from "react-router";
import AuthForm from "../components/AuthForm.tsx";
import screen from "../components/Screen.module.css";
import styles from "./AccountScreen.module.css";

// /login
function LoginScreen() {
  // Where the user was when the login was needed. Passed on, so sign-up returns there too.
  const { state } = useLocation();
  return (
    <main className={screen.screen}>
      <h1>Log in</h1>
      {state?.from === "/workout" && (
        <p role="status">Log in to continue. Your workout is still on this phone.</p>
      )}
      {state?.from === "/coach" && <p role="status">Log in to talk to the coach.</p>}
      <AuthForm mode="login" />
      <p className={screen.muted}>
        No account yet?{" "}
        <Link to="/signup" replace state={state} className={styles.link}>
          Create one
        </Link>
      </p>
    </main>
  );
}

export default LoginScreen;
