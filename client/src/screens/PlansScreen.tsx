import { useQuery } from "@tanstack/react-query";
import { Link, useLocation } from "react-router";
import { fetchPlans } from "../api.ts";
import screen from "../components/Screen.module.css";
import { useCurrentUser } from "../lib/current-user.ts";
import { loadWorkoutDraft } from "../lib/workout-draft.ts";
import styles from "./PlansScreen.module.css";

function PlansScreen() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["plans"],
    queryFn: fetchPlans,
    retry: 1,
  });
  const inProgress = loadWorkoutDraft(useCurrentUser().id);
  // Set by the workout screen when it comes here after a successful save.
  const workoutSaved = useLocation().state?.workoutSaved === true;

  return (
    <main className={screen.screen}>
      <div className={styles.header}>
        <h1>My plans</h1>
        <div className={styles.headerActions}>
          {/* With no plans, the empty state below has its own button. */}
          {data && data.length > 0 && (
            <Link to="/plans/new" className={styles.button}>
              New plan
            </Link>
          )}
          <Link to="/account" className={styles.account} aria-label="Account">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 21c0-4 3.5-6 8-6s8 2 8 6" />
            </svg>
          </Link>
        </div>
      </div>

      {workoutSaved && !inProgress && <p role="status">Workout saved.</p>}

      {/* Above the list and independent of it, so it works with no signal. */}
      {inProgress && (
        <Link to="/workout" className={styles.resume}>
          <span className={styles.name}>Continue workout</span>
          <span>
            {inProgress.planName} · {inProgress.dayName}
          </span>
        </Link>
      )}

      {isPending && <p className={screen.muted}>Loading…</p>}

      {isError && (
        <div>
          <p>Could not load the plans.</p>
          <button type="button" className={styles.buttonOutline} onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}

      {data && data.length === 0 && (
        <div className={styles.empty}>
          <p className={screen.muted}>You have no plans yet.</p>
          <Link to="/plans/new" className={styles.button}>
            Create your first plan
          </Link>
        </div>
      )}

      {data && data.length > 0 && (
        <ul className={styles.list}>
          {data.map((plan) => (
            <li key={plan.id} className={styles.row}>
              <Link to={`/plans/${plan.id}`} className={styles.item}>
                <span className={styles.name}>{plan.name}</span>
                <span className={screen.muted}>
                  {plan.dayCount} {plan.dayCount === 1 ? "day" : "days"}
                </span>
              </Link>
              {/* One workout at a time, so there is no Start while one is in progress. It is
                  next to the plan's link, not inside it: tapping it must not open the editor. */}
              {!inProgress && (
                <Link
                  to={`/plans/${plan.id}/start`}
                  className={styles.start}
                  aria-label={`Start workout: ${plan.name}`}
                >
                  Start workout
                </Link>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default PlansScreen;
