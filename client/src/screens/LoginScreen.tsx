import { Link } from "react-router";
import AuthForm from "../components/AuthForm.tsx";
import screen from "../components/Screen.module.css";
import styles from "./AccountScreen.module.css";

// /login
function LoginScreen() {
  return (
    <main className={screen.screen}>
      <h1>Log in</h1>
      <AuthForm mode="login" />
      <p className={screen.muted}>
        No account yet?{" "}
        <Link to="/signup" replace className={styles.link}>
          Create one
        </Link>
      </p>
    </main>
  );
}

export default LoginScreen;
