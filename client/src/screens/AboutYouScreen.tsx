import { Link, useNavigate } from "react-router";
import ProfileSection from "../components/ProfileSection.tsx";
import screen from "../components/Screen.module.css";
import styles from "./AccountScreen.module.css";

// /about-you: shown once, right after sign-up. Save and Skip both continue to the plans.
function AboutYouScreen() {
  const navigate = useNavigate();
  return (
    <main className={screen.screen}>
      <h1>About you</h1>
      <ProfileSection onSaved={() => navigate("/plans", { replace: true })} />
      {/* Outside the form, so it works also when the profile could not be loaded. */}
      <p>
        <Link to="/plans" replace className={styles.link}>
          Skip
        </Link>
      </p>
    </main>
  );
}

export default AboutYouScreen;
