import { Link } from "react-router";
import AuthForm from "../components/AuthForm.tsx";
import screen from "../components/Screen.module.css";
import styles from "./AccountScreen.module.css";

// /signup
function SignupScreen() {
  return (
    <main className={screen.screen}>
      <h1>Create account</h1>
      <AuthForm mode="signup" />
      <p className={screen.muted}>
        Already have an account?{" "}
        <Link to="/login" replace className={styles.link}>
          Log in
        </Link>
      </p>
    </main>
  );
}

export default SignupScreen;
