import type { PlanDay } from "@training/shared";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { fetchExercises, fetchPlan } from "../api.ts";
import screen from "../components/Screen.module.css";
import { loadWorkoutDraft, newWorkoutDraft, saveWorkoutDraft } from "../lib/workout-draft.ts";
import styles from "./StartWorkoutScreen.module.css";

// /plans/:id/start: pick a day of the plan. Tapping it starts the workout.
function StartWorkoutScreen() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const [storageFailed, setStorageFailed] = useState(false);

  const planQuery = useQuery({ queryKey: ["plan", id], queryFn: () => fetchPlan(id), retry: 1 });
  // The plan only stores exercise ids; the names come from the cached library.
  const libraryQuery = useQuery({ queryKey: ["exercises"], queryFn: fetchExercises, retry: 1 });

  // One workout at a time: starting another would overwrite the one in progress.
  if (loadWorkoutDraft()) return <Navigate to="/workout" replace />;

  const plan = planQuery.data;
  const library = libraryQuery.data;

  function start(day: PlanDay) {
    if (!plan || !library) return;
    try {
      saveWorkoutDraft(newWorkoutDraft(plan, day, library));
    } catch {
      setStorageFailed(true);
      return;
    }
    // Replaces this page, so "back" from the workout goes to the plans list.
    navigate("/workout", { replace: true });
  }

  return (
    <main className={screen.screen}>
      <Link to="/plans" className={styles.back}>
        ← Plans
      </Link>

      {plan === null && <p>Plan not found.</p>}

      {(planQuery.isError || libraryQuery.isError) && (
        <div>
          <p>Could not load the plan.</p>
          <button
            type="button"
            className={styles.retry}
            onClick={() => {
              if (planQuery.isError) planQuery.refetch();
              if (libraryQuery.isError) libraryQuery.refetch();
            }}
          >
            Retry
          </button>
        </div>
      )}

      {(planQuery.isPending || libraryQuery.isPending) && <p className={screen.muted}>Loading…</p>}

      {plan && library && (
        <>
          <h1>{plan.name}</h1>
          <p className={screen.muted}>Choose a day to start the workout.</p>
          {storageFailed && (
            <p role="alert">
              This browser does not let the app store the workout. Check that it is not in private
              mode and try again.
            </p>
          )}
          <ul className={styles.days}>
            {plan.days.map((day) => (
              <li key={day.id}>
                <button type="button" className={styles.day} onClick={() => start(day)}>
                  <span className={styles.dayName}>{day.name}</span>
                  <span className={screen.muted}>
                    {day.exercises
                      .map((item) => library.find((e) => e.id === item.exerciseId)?.name)
                      .filter(Boolean)
                      .join(", ")}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  );
}

export default StartWorkoutScreen;
