import { useQuery } from "@tanstack/react-query";
import { fetchWorkouts } from "../api.ts";
import screen from "../components/Screen.module.css";
import styles from "./HistoryScreen.module.css";

// The dates are stored in UTC and shown in the phone's time zone. The UI is in English, so
// the format is fixed and does not follow the phone's language.
const dateFormat = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
});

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
            <li key={workout.id} className={styles.item}>
              <span className={screen.muted}>
                {dateFormat.format(new Date(workout.finishedAt))}
              </span>
              <span className={styles.name}>{workout.dayName}</span>
              <span className={screen.muted}>
                {workout.planName} · {plural(workout.exerciseCount, "exercise")} ·{" "}
                {plural(workout.setCount, "set")}
              </span>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default HistoryScreen;
