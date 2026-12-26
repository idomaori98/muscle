import { READY_PLANS } from "@training/shared";
import { Link } from "react-router";
import { useUserQuery } from "../components/AuthGates.tsx";
import MyPlans from "../components/MyPlans.tsx";
import screen from "../components/Screen.module.css";
import styles from "./PlansScreen.module.css";

// /plans: the user's own plans, and under them the ready-made ones. A guest sees only the
// ready-made ones.
function PlansScreen() {
  // `null` is a guest. While the answer is unknown, only the ready-made plans show.
  const { data: user } = useUserQuery();

  return (
    <main className={screen.screen}>
      {user ? <MyPlans key={user.id} userId={user.id} /> : <h1>Plans</h1>}

      <h2 className={styles.section}>Ready-made plans</h2>
      <ul className={styles.list}>
        {READY_PLANS.map((plan) => (
          <li key={plan.slug} className={styles.row}>
            <Link to={`/plans/ready/${plan.slug}`} className={styles.item}>
              <span className={styles.name}>{plan.name}</span>
              <span className={screen.muted}>{plan.days.length} days</span>
            </Link>
          </li>
        ))}
      </ul>

      {user === null && (
        <p>
          <Link to="/login" className={styles.login}>
            Log in
          </Link>{" "}
          to build your own plans and log workouts.
        </p>
      )}
    </main>
  );
}

export default PlansScreen;
