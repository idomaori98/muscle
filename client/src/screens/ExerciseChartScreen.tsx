import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import { fetchExerciseHistory, fetchExercises } from "../api.ts";
import screen from "../components/Screen.module.css";
import { exerciseMetrics } from "../lib/exercise-metrics.ts";
import { formatDate } from "../lib/format-date.ts";
import styles from "./ExerciseChartScreen.module.css";

// The chart library is large, so it is downloaded only here. The download can fail (no
// signal, or a new version was deployed), and then the list below still works.
const ProgressChart = lazy(() =>
  import("../components/ProgressChart.tsx").catch(() => ({
    default: () => <p role="alert">Could not load the chart. Reload the app to try again.</p>,
  })),
);

// /history/exercise/:exerciseId: one exercise over time.
function ExerciseChartScreen() {
  const { exerciseId = "" } = useParams();
  const navigate = useNavigate();
  // "default" means the app was opened on this URL, so there is no page to go back to.
  const openedHere = useLocation().key === "default";
  const [selected, setSelected] = useState(0);
  const historyQuery = useQuery({
    queryKey: ["exercise-history", exerciseId],
    queryFn: () => fetchExerciseHistory(exerciseId),
    retry: 1,
  });
  const libraryQuery = useQuery({ queryKey: ["exercises"], queryFn: fetchExercises, retry: 1 });

  const sessions = historyQuery.data;
  const exercise = libraryQuery.data?.find((item) => item.id === exerciseId);
  const metrics =
    sessions && exercise ? exerciseMetrics(sessions, exercise.equipment === "bodyweight") : [];
  const metric = metrics[selected] ?? metrics[0];
  const points =
    metric && sessions
      ? sessions.map(({ workoutId, finishedAt, sets }) => ({
          workoutId,
          finishedAt,
          value: metric.value(sets),
        }))
      : [];

  return (
    <main className={screen.screen}>
      <button
        type="button"
        className={styles.back}
        onClick={() => (openedHere ? navigate("/history") : navigate(-1))}
      >
        ← Back
      </button>

      {(historyQuery.isError || libraryQuery.isError) && (
        <div>
          <p>Could not load the exercise history.</p>
          <button
            type="button"
            className={styles.option}
            onClick={() => {
              if (historyQuery.isError) historyQuery.refetch();
              if (libraryQuery.isError) libraryQuery.refetch();
            }}
          >
            Retry
          </button>
        </div>
      )}
      {(historyQuery.isPending || libraryQuery.isPending) && (
        <p className={screen.muted}>Loading…</p>
      )}
      {libraryQuery.data && !exercise && <p>Exercise not found.</p>}

      {exercise && <h1 className={styles.title}>{exercise.name}</h1>}
      {exercise && sessions?.length === 0 && (
        <p className={screen.muted}>No workouts with this exercise yet.</p>
      )}

      {metric && points.length > 0 && (
        <>
          {metrics.length > 1 ? (
            <div className={styles.toggle}>
              {metrics.map((item, index) => (
                <button
                  key={item.label}
                  type="button"
                  className={styles.option}
                  aria-pressed={item === metric}
                  onClick={() => setSelected(index)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          ) : (
            <p className={screen.muted}>{metric.label}</p>
          )}

          <Suspense fallback={<p className={screen.muted}>Loading…</p>}>
            <ProgressChart points={points} unit={metric.unit} />
          </Suspense>

          {/* The same numbers as text, newest first. */}
          <ul className={styles.list}>
            {points.toReversed().map((point) => (
              <li key={point.workoutId} className={styles.row}>
                <span className={screen.muted}>{formatDate(point.finishedAt)}</span>
                <span>
                  {point.value} {metric.unit}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

export default ExerciseChartScreen;
