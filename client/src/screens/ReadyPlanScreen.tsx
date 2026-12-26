import { useQuery } from "@tanstack/react-query";
import { READY_PLANS } from "@training/shared";
import { Link, useParams } from "react-router";
import { fetchExercises } from "../api.ts";
import { useUserQuery } from "../components/AuthGates.tsx";
import screen from "../components/Screen.module.css";
import styles from "./ReadyPlanScreen.module.css";

// /plans/ready/:slug: one ready-made plan, to read. Open to everyone.
function ReadyPlanScreen() {
  const { slug } = useParams();
  const plan = READY_PLANS.find((item) => item.slug === slug);
  // `null` is a guest. While the answer is unknown, neither button shows.
  const { data: user } = useUserQuery();
  // The plan only names slugs; the exercise names come from the cached library.
  const { data: library, isError, refetch } = useQuery({
    queryKey: ["exercises"],
    queryFn: fetchExercises,
    retry: 1,
  });

  return (
    <main className={screen.screen}>
      <Link to="/plans" className={styles.back}>
        ← Plans
      </Link>

      {!plan && <p>Plan not found.</p>}

      {plan && (
        <>
          <h1>{plan.name}</h1>
          {/* The copy is saved only when the user saves it in the editor. */}
          {user && (
            <Link to={`/plans/new?from=${plan.slug}`} className={styles.use}>
              Use this plan
            </Link>
          )}
          {user === null && (
            // `from` brings the user back to this plan after the login.
            <Link to="/login" state={{ from: `/plans/ready/${plan.slug}` }} className={styles.use}>
              Log in to use this plan
            </Link>
          )}
          {isError && (
            <div>
              <p>Could not load the exercises.</p>
              <button type="button" className={styles.retry} onClick={() => refetch()}>
                Retry
              </button>
            </div>
          )}
          {!library && !isError && <p className={screen.muted}>Loading…</p>}
          {library &&
            plan.days.map((day) => (
              <section key={day.name} className={styles.day}>
                <h2 className={styles.dayName}>{day.name}</h2>
                <ul className={styles.exercises}>
                  {day.exercises.map((exercise) => (
                    <li key={exercise.slug} className={styles.exercise}>
                      <span>{library.find((item) => item.slug === exercise.slug)?.name}</span>
                      <span className={styles.sets}>
                        {exercise.sets} × {exercise.reps}
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </>
      )}
    </main>
  );
}

export default ReadyPlanScreen;
