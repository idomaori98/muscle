import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import screen from "../components/Screen.module.css";
import { clearWorkoutDraft, loadWorkoutDraft } from "../lib/workout-draft.ts";
import styles from "./WorkoutScreen.module.css";

// /workout: the workout in progress, read from the phone. For now it only shows the day's
// exercises; the set fields and Finish come in the next steps.
function WorkoutScreen() {
  const navigate = useNavigate();
  const [draft] = useState(loadWorkoutDraft);
  const [discarding, setDiscarding] = useState(false);

  if (!draft) return <Navigate to="/plans" replace />;

  function discard() {
    clearWorkoutDraft();
    navigate("/plans", { replace: true });
  }

  return (
    <main className={screen.screen}>
      <h1 className={styles.title}>{draft.dayName}</h1>
      <p className={screen.muted}>{draft.planName}</p>

      <ul className={styles.list}>
        {draft.exercises.map((exercise, index) => (
          // The same exercise may appear twice, and the list never changes order.
          <li key={index} className={styles.exercise}>
            <span className={styles.name}>{exercise.name}</span>
            <span className={screen.muted}>
              {exercise.plannedSets} {exercise.plannedSets === 1 ? "set" : "sets"},{" "}
              {exercise.repMin === exercise.repMax
                ? exercise.repMin
                : `${exercise.repMin}–${exercise.repMax}`}{" "}
              reps
            </span>
          </li>
        ))}
      </ul>

      {/* Two taps, because a discarded workout cannot be brought back. */}
      {discarding ? (
        <div className={styles.confirm}>
          <span>Discard this workout?</span>
          <button type="button" className={styles.danger} onClick={discard}>
            Discard
          </button>
          <button type="button" className={styles.small} onClick={() => setDiscarding(false)}>
            Keep
          </button>
        </div>
      ) : (
        <button type="button" className={styles.small} onClick={() => setDiscarding(true)}>
          Discard workout
        </button>
      )}
    </main>
  );
}

export default WorkoutScreen;
