import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { fetchWorkouts } from "../api.ts";
import screen from "../components/Screen.module.css";
import { formatDate } from "../lib/format-date.ts";
import styles from "./HistoryScreen.module.css";

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

// /history: the saved workouts, newest first.
function HistoryScreen() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["workouts"],
    queryFn: fetchWorkouts,
    retry: 1,
  });

  return (
    <main className={screen.screen}>
      <h1>History</h1>

      {isPending && <p className={screen.muted}>Loading…</p>}

      {isError && (
        <div>
          <p>Could not load the history.</p>
          <button type="button" className={styles.retry} onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}

      {data && data.length === 0 && (
        <p className={screen.muted}>No workouts yet. A finished workout appears here.</p>
      )}

      {data && data.length > 0 && (
        <ul className={styles.list}>
          {data.map((workout) => (
            <li key={workout.id}>
              <Link to={`/history/${workout.id}`} className={styles.item}>
                <span className={screen.muted}>{formatDate(workout.finishedAt)}</span>
                <span className={styles.name}>{workout.dayName}</span>
                <span className={screen.muted}>
                  {workout.planName} · {plural(workout.exerciseCount, "exercise")} ·{" "}
                  {plural(workout.setCount, "set")}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default HistoryScreen;
