import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import screen from "../components/Screen.module.css";
import WorkoutExercise from "../components/WorkoutExercise.tsx";
import {
  clearWorkoutDraft,
  loadWorkoutDraft,
  saveWorkoutDraft,
  type WorkoutDraftExercise,
} from "../lib/workout-draft.ts";
import styles from "./WorkoutScreen.module.css";

// /workout: the workout in progress. It is read from the phone once, and every change is
// written back at once, so closing the app loses nothing. Finish comes in the next step.
function WorkoutScreen() {
  const navigate = useNavigate();
  const [draft, setDraft] = useState(loadWorkoutDraft);
  const [storageFailed, setStorageFailed] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  if (!draft) return <Navigate to="/plans" replace />;

  function updateExercise(index: number, value: WorkoutDraftExercise) {
    if (!draft) return;
    const next = {
      ...draft,
      exercises: draft.exercises.map((item, i) => (i === index ? value : item)),
    };
    setDraft(next);
    try {
      saveWorkoutDraft(next);
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }

  function discard() {
    clearWorkoutDraft();
    navigate("/plans", { replace: true });
  }

  return (
    <main className={screen.screen}>
      <h1 className={styles.title}>{draft.dayName}</h1>
      <p className={screen.muted}>{draft.planName}</p>

      {storageFailed && (
        <p role="alert">
          The last change was not saved on this phone. Keep the app open until you finish.
        </p>
      )}

      {/* The same exercise may appear twice, and the list never changes order. */}
      {draft.exercises.map((exercise, index) => (
        <WorkoutExercise
          key={index}
          value={exercise}
          onChange={(value) => updateExercise(index, value)}
        />
      ))}

      {/* Two taps, because a discarded workout cannot be brought back. */}
      <div className={styles.discard}>
        {discarding ? (
          <>
            <span>Discard this workout?</span>
            <button type="button" className={styles.danger} onClick={discard}>
              Discard
            </button>
            <button type="button" className={styles.small} onClick={() => setDiscarding(false)}>
              Keep
            </button>
          </>
        ) : (
          <button type="button" className={styles.small} onClick={() => setDiscarding(true)}>
            Discard workout
          </button>
        )}
      </div>
    </main>
  );
}

export default WorkoutScreen;
