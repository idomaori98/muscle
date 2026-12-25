import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate, useParams } from "react-router";
import { deleteWorkout, fetchExercises, fetchWorkout } from "../api.ts";
import screen from "../components/Screen.module.css";
import { formatDate } from "../lib/format-date.ts";
import styles from "./WorkoutDetailsScreen.module.css";

// /history/:id: one saved workout, its exercises and sets, and a button to delete it.
function WorkoutDetailsScreen() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const workoutQuery = useQuery({
    queryKey: ["workout", id],
    queryFn: () => fetchWorkout(id),
    retry: 1,
  });
  // A workout only stores exercise ids; the names come from the cached library.
  const libraryQuery = useQuery({ queryKey: ["exercises"], queryFn: fetchExercises, retry: 1 });

  const remove = useMutation({
    // By default a mutation waits silently while offline. A delete should not run later.
    networkMode: "always",
    mutationFn: deleteWorkout,
    onSuccess: () => {
      // Removed and not only marked old, so the deleted workout never flashes on the list.
      queryClient.removeQueries({ queryKey: ["workouts"] });
      queryClient.removeQueries({ queryKey: ["exercise-history"] });
      navigate("/history", { replace: true });
    },
  });

  function confirmDelete() {
    if (!window.confirm("Delete this workout? This cannot be undone.")) return;
    remove.mutate(id);
  }

  const workout = workoutQuery.data;
  const library = libraryQuery.data;

  return (
    <main className={screen.screen}>
      <Link to="/history" className={styles.back}>
        ← History
      </Link>

      {workout === null && <p>Workout not found.</p>}
      {(workoutQuery.isError || libraryQuery.isError) && (
        <div>
          <p>Could not load the workout.</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => {
              if (workoutQuery.isError) workoutQuery.refetch();
              if (libraryQuery.isError) libraryQuery.refetch();
            }}
          >
            Retry
          </button>
        </div>
      )}
      {(workoutQuery.isPending || libraryQuery.isPending) && (
        <p className={screen.muted}>Loading…</p>
      )}

      {workout && library && (
        <>
          <h1 className={styles.title}>{workout.dayName}</h1>
          <p className={screen.muted}>
            {formatDate(workout.finishedAt)} · {workout.planName}
          </p>

          {/* The same exercise may appear twice, and the list never changes order. */}
          {workout.exercises.map((exercise, index) => (
            <section key={index} className={styles.exercise}>
              <h2 className={styles.name}>
                <Link to={`/history/exercise/${exercise.exerciseId}`} className={styles.chartLink}>
                  <span>{library.find((item) => item.id === exercise.exerciseId)?.name}</span>
                  <span className={styles.chartHint}>Chart →</span>
                </Link>
              </h2>
              <ol className={styles.sets}>
                {exercise.sets.map((set, setIndex) => (
                  <li key={setIndex} className={styles.set}>
                    <span className={screen.muted}>Set {setIndex + 1}</span>
                    {/* 0 kg means no added weight, as in a bodyweight pull-up. */}
                    <span>
                      {set.weight > 0 && `${set.weight} kg × `}
                      {set.reps} {set.reps === 1 ? "rep" : "reps"}
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ))}

          {remove.isError && (
            <p role="alert">Could not delete the workout. Check your connection and try again.</p>
          )}
          <button
            type="button"
            className={styles.delete}
            disabled={remove.isPending}
            onClick={confirmDelete}
          >
            {remove.isPending ? "Deleting…" : "Delete workout"}
          </button>
        </>
      )}
    </main>
  );
}

export default WorkoutDetailsScreen;
