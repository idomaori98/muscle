import type { PlanDay } from "@training/shared";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { fetchExercises, fetchLastSets, fetchPlan } from "../api.ts";
import screen from "../components/Screen.module.css";
import { useCurrentUser } from "../lib/current-user.ts";
import { loadWorkoutDraft, newWorkoutDraft, saveWorkoutDraft } from "../lib/workout-draft.ts";
import styles from "./StartWorkoutScreen.module.css";

// /plans/:id/start: pick a day of the plan. Tapping it starts the workout.
function StartWorkoutScreen() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const { id: userId } = useCurrentUser();

  const planQuery = useQuery({ queryKey: ["plan", id], queryFn: () => fetchPlan(id), retry: 1 });
  // The plan only stores exercise ids; the names come from the cached library.
  const libraryQuery = useQuery({ queryKey: ["exercises"], queryFn: fetchExercises, retry: 1 });

  // Last time's numbers are fetched now and copied into the draft. An untouched set is saved
  // with them, so they must be on the phone for the whole workout, with or without signal.
  const start = useMutation({
    // By default a mutation waits silently while offline. Here it should fail and say so.
    networkMode: "always",
    mutationFn: async (day: PlanDay) => {
      if (!planQuery.data || !libraryQuery.data) return;
      const lastSets = await fetchLastSets(day.exercises.map((item) => item.exerciseId));
      saveWorkoutDraft(userId, newWorkoutDraft(planQuery.data, day, libraryQuery.data, lastSets));
    },
    // Replaces this page, so "back" from the workout goes to the plans list.
    onSuccess: () => navigate("/workout", { replace: true }),
  });

  // One workout at a time: starting another would overwrite the one in progress.
  if (loadWorkoutDraft(userId)) return <Navigate to="/workout" replace />;

  const plan = planQuery.data;
  const library = libraryQuery.data;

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
          {start.isError && (
            <p role="alert">
              Could not start the workout. Check your connection, and that the browser is not in
              private mode, and try again.
            </p>
          )}
          <ul className={styles.days}>
            {plan.days.map((day) => (
              <li key={day.id}>
                <button
                  type="button"
                  className={styles.day}
                  disabled={start.isPending}
                  onClick={() => start.mutate(day)}
                >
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
