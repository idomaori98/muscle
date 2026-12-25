import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { saveWorkout } from "../api.ts";
import screen from "../components/Screen.module.css";
import WorkoutExercise from "../components/WorkoutExercise.tsx";
import { useCurrentUser } from "../lib/current-user.ts";
import {
  clearWorkoutDraft,
  isReadyToFinish,
  loadWorkoutDraft,
  saveWorkoutDraft,
  toWorkoutInput,
  type WorkoutDraft,
  type WorkoutDraftExercise,
} from "../lib/workout-draft.ts";
import styles from "./WorkoutScreen.module.css";

// /workout: the workout in progress. It is read from the phone once, and every change is
// written back at once, so closing the app loses nothing. Finish sends it to the server.
function WorkoutScreen() {
  const navigate = useNavigate();
  const { id: userId } = useCurrentUser();
  const [draft, setDraft] = useState(() => loadWorkoutDraft(userId));
  const [storageFailed, setStorageFailed] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  // True after a tap on Finish that found something missing.
  const [showMissing, setShowMissing] = useState(false);
  // Set by a tap on Finish. While it is set, the question is open and the boxes are locked.
  const [finishedAt, setFinishedAt] = useState<string | null>(null);

  const save = useMutation({
    // By default a mutation waits silently while offline. Here it should fail and say so.
    networkMode: "always",
    mutationFn: (input: { draft: WorkoutDraft; finishedAt: string; useNextTime: boolean }) =>
      saveWorkout(toWorkoutInput(input.draft, input.finishedAt, input.useNextTime)),
    // The draft is deleted only now, when the server has the workout.
    onSuccess: () => {
      clearWorkoutDraft(userId);
      navigate("/plans", { replace: true, state: { workoutSaved: true } });
    },
  });

  if (!draft) return <Navigate to="/plans" replace />;

  function finish() {
    if (!draft) return;
    if (!isReadyToFinish(draft)) {
      setShowMissing(true);
      return;
    }
    setFinishedAt(new Date().toISOString());
  }

  function answer(useNextTime: boolean) {
    if (draft && finishedAt) save.mutate({ draft, finishedAt, useNextTime });
  }

  function updateExercise(index: number, value: WorkoutDraftExercise) {
    if (!draft) return;
    const next = {
      ...draft,
      exercises: draft.exercises.map((item, i) => (i === index ? value : item)),
    };
    setDraft(next);
    try {
      saveWorkoutDraft(userId, next);
      setStorageFailed(false);
    } catch {
      setStorageFailed(true);
    }
  }

  function discard() {
    clearWorkoutDraft(userId);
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

      {/* Locked while the question is open, so what is sent is exactly what was checked. */}
      <fieldset className={styles.exercises} disabled={finishedAt !== null}>
        {/* The same exercise may appear twice, and the list never changes order. */}
        {draft.exercises.map((exercise, index) => (
          <WorkoutExercise
            key={index}
            value={exercise}
            showMissing={showMissing}
            onChange={(value) => updateExercise(index, value)}
          />
        ))}
      </fieldset>

      {finishedAt === null && (
        // Two taps, because a discarded workout cannot be brought back.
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
      )}

      <div className={styles.finishBar}>
        {finishedAt === null ? (
          <>
            {showMissing && !isReadyToFinish(draft) && (
              <span className={styles.error} role="alert">
                {draft.exercises.every((exercise) => exercise.sets.length === 0)
                  ? "Add at least one set to finish."
                  : "Some boxes still need a number. They are marked in red."}
              </span>
            )}
            <button type="button" className={styles.primary} onClick={finish}>
              Finish workout
            </button>
          </>
        ) : (
          <>
            <strong>Use today's numbers next time?</strong>
            <span className={screen.muted}>The workout is saved either way.</span>
            {save.isError && (
              <span className={styles.error} role="alert">
                Could not save the workout. It is still on this phone, so you can try again.
              </span>
            )}
            <button
              type="button"
              className={styles.primary}
              disabled={save.isPending}
              onClick={() => answer(true)}
            >
              {save.isPending && save.variables.useNextTime ? "Saving…" : "Use today's numbers"}
            </button>
            <button
              type="button"
              className={styles.small}
              disabled={save.isPending}
              onClick={() => answer(false)}
            >
              {save.isPending && !save.variables.useNextTime ? "Saving…" : "Keep previous numbers"}
            </button>
            <button
              type="button"
              className={styles.back}
              disabled={save.isPending}
              onClick={() => {
                save.reset();
                setFinishedAt(null);
              }}
            >
              Back to the workout
            </button>
          </>
        )}
      </div>
    </main>
  );
}

export default WorkoutScreen;
