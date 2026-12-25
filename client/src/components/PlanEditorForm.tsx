import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Exercise, MAX_EXERCISES_PER_DAY, MAX_PLAN_DAYS } from "@training/shared";
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { deletePlan, fetchExercises, savePlan } from "../api.ts";
import { moveItem } from "../lib/arrays.ts";
import {
  type DraftDay,
  type DraftPlan,
  newDraftDay,
  newDraftExercise,
  toPlanInput,
} from "../lib/draft-plan.ts";
import {
  NAME_KEY,
  dayExercisesKey,
  dayNameKey,
  errorKey,
  isLiveErrorKey,
  missingKey,
  validateDraft,
} from "../lib/validate-draft.ts";
import ExercisePicker from "./ExercisePicker.tsx";
import PlannedSets from "./PlannedSets.tsx";
import { formatLabel } from "../lib/labels.ts";
import screen from "./Screen.module.css";
import styles from "./PlanEditorForm.module.css";

// The editor's form: the plan name and the days, one day shown at a time (tabs).
// The whole plan is one piece of state, so a single save sends it at once. `planId` is
// set when editing an existing plan (save replaces it) and missing for a new one.
function PlanEditorForm({ initial, planId }: { initial: DraftPlan; planId?: string }) {
  const [name, setName] = useState(initial.name);
  const [days, setDays] = useState<DraftDay[]>(initial.days);
  const [selected, setSelected] = useState(0);

  const [picking, setPicking] = useState(false);
  // False until the first tap on Save; then every problem is shown, not only the numbers.
  const [showAll, setShowAll] = useState(false);

  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const save = useMutation({
    mutationFn: (draft: DraftPlan) => savePlan(planId, toPlanInput(draft)),
    onSuccess: async () => {
      // The list and any cached copy of a plan are out of date now.
      await queryClient.invalidateQueries({ queryKey: ["plans"] });
      queryClient.removeQueries({ queryKey: ["plan"] });
      navigate("/plans");
    },
  });

  const remove = useMutation({
    // By default a mutation waits silently while offline. A delete should not run later.
    networkMode: "always",
    mutationFn: deletePlan,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["plans"] });
      queryClient.removeQueries({ queryKey: ["plan"] });
      navigate("/plans", { replace: true });
    },
  });

  function removePlan(id: string) {
    const label = initial.name || "this plan";
    if (!window.confirm(`Delete "${label}"? Past workouts are kept. This cannot be undone.`)) return;
    remove.mutate(id);
  }

  // The same cached list the Library uses. It gives the names for the planned exercises
  // (the plan only stores ids) and feeds the picker.
  const exercisesQuery = useQuery({ queryKey: ["exercises"], queryFn: fetchExercises, retry: 1 });
  const exercisesById = useMemo(
    () => new Map((exercisesQuery.data ?? []).map((exercise) => [exercise.id, exercise])),
    [exercisesQuery.data],
  );

  const day = days[selected];

  // The shared rules check the numbers on every change, so a mistake shows at once.
  const allErrors = useMemo(
    () => validateDraft({ name, days }, (id) => exercisesById.get(id)?.equipment),
    [name, days, exercisesById],
  );
  const errors = useMemo(
    () =>
      showAll
        ? allErrors
        : Object.fromEntries(Object.entries(allErrors).filter(([key]) => isLiveErrorKey(key))),
    [allErrors, showAll],
  );
  const dayHasErrors = (dayIndex: number) =>
    Object.keys(errors).some((key) => key.startsWith(`${dayIndex}.`));

  function onSave() {
    setShowAll(true);
    const keys = Object.keys(allErrors);
    if (keys.length > 0) {
      // Jump to the first day with a problem, and to the top where the name is.
      const first = days.findIndex((_, index) => keys.some((key) => key.startsWith(`${index}.`)));
      if (first >= 0) setSelected(first);
      window.scrollTo({ top: 0 });
      return;
    }
    save.mutate({ name, days });
  }

  function updateExercise(index: number, patch: Partial<DraftDay["exercises"][number]>) {
    updateExercises((list) => list.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  function updateDayName(value: string) {
    setDays((previous) =>
      previous.map((item, index) => (index === selected ? { ...item, name: value } : item)),
    );
  }

  // Changes only the exercises of the selected day.
  function updateExercises(change: (list: DraftDay["exercises"]) => DraftDay["exercises"]) {
    setDays((previous) =>
      previous.map((item, index) =>
        index === selected ? { ...item, exercises: change(item.exercises) } : item,
      ),
    );
  }

  function addExercise(exercise: Exercise) {
    updateExercises((list) => [...list, newDraftExercise(exercise.id)]);
    setPicking(false);
  }

  function addDay() {
    setDays((previous) => [...previous, newDraftDay(`Day ${previous.length + 1}`)]);
    setSelected(days.length);
  }

  function removeDay() {
    if (!window.confirm(`Delete "${day.name || "this day"}" and its exercises?`)) return;
    setDays((previous) => previous.filter((_, index) => index !== selected));
    setSelected(Math.max(0, selected - 1));
  }

  return (
    <main className={screen.screen}>
      <Link to="/plans" className={styles.back}>
        ← Plans
      </Link>

      <label className={styles.field}>
        <span className={screen.muted}>Plan name</span>
        <input
          className={styles.input}
          value={name}
          maxLength={80}
          placeholder="For example: Push Pull Legs"
          aria-invalid={errors[NAME_KEY] ? true : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        {errors[NAME_KEY] && <span className={styles.error}>{errors[NAME_KEY]}</span>}
      </label>

      <div className={styles.tabs} role="tablist" aria-label="Days">
        {days.map((item, index) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={index === selected}
            className={index === selected ? `${styles.tab} ${styles.tabActive}` : styles.tab}
            onClick={() => setSelected(index)}
          >
            {item.name.trim() || `Day ${index + 1}`}
            {dayHasErrors(index) && <span aria-label="has errors"> ⚠</span>}
          </button>
        ))}
        {days.length < MAX_PLAN_DAYS && (
          <button type="button" className={styles.tab} onClick={addDay} aria-label="Add day">
            +
          </button>
        )}
      </div>

      <section className={styles.day}>
        <label className={styles.field}>
          <span className={screen.muted}>Day name</span>
          <input
            className={styles.input}
            value={day.name}
            maxLength={50}
            aria-invalid={errors[dayNameKey(selected)] ? true : undefined}
            onChange={(event) => updateDayName(event.target.value)}
          />
          {errors[dayNameKey(selected)] && (
            <span className={styles.error}>{errors[dayNameKey(selected)]}</span>
          )}
        </label>

        <div className={styles.actions}>
          <button
            type="button"
            className={`${styles.small} ${styles.danger}`}
            disabled={days.length === 1}
            onClick={removeDay}
          >
            Delete day
          </button>
        </div>

        {day.exercises.length === 0 &&
          (errors[dayExercisesKey(selected)] ? (
            <p className={styles.error}>{errors[dayExercisesKey(selected)]}</p>
          ) : (
            <p className={screen.muted}>No exercises in this day yet.</p>
          ))}

        <ul className={styles.exercises}>
          {day.exercises.map((planned, index) => {
            const exercise = exercisesById.get(planned.exerciseId);
            const dayIndex = selected;
            return (
              <li key={`${index}-${planned.exerciseId}`} className={styles.exercise}>
                <div className={styles.exerciseTop}>
                  <div className={styles.exerciseText}>
                    <span className={styles.exerciseName}>{exercise?.name ?? "…"}</span>
                    {exercise && (
                      <span className={screen.muted}>
                        {formatLabel(exercise.primaryMuscle)} · {formatLabel(exercise.equipment)}
                      </span>
                    )}
                  </div>
                  <div className={styles.exerciseActions}>
                    <button
                      type="button"
                      className={styles.icon}
                      aria-label="Move up"
                      disabled={index === 0}
                      onClick={() => updateExercises((list) => moveItem(list, index, -1))}
                    >
                      ↑
                    </button>
                    <button
                      type="button"
                      className={styles.icon}
                      aria-label="Move down"
                      disabled={index === day.exercises.length - 1}
                      onClick={() => updateExercises((list) => moveItem(list, index, 1))}
                    >
                      ↓
                    </button>
                    <button
                      type="button"
                      className={`${styles.icon} ${styles.danger}`}
                      aria-label="Remove exercise"
                      onClick={() => updateExercises((list) => list.filter((_, i) => i !== index))}
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <PlannedSets
                  sets={planned.sets}
                  weightOptional={exercise?.equipment === "bodyweight"}
                  errors={planned.sets.map((_, set) => ({
                    reps: errors[errorKey(dayIndex, index, set, "reps")],
                    weight:
                      errors[errorKey(dayIndex, index, set, "weight")] ??
                      errors[missingKey(dayIndex, index, set)],
                  }))}
                  onChange={(sets) => updateExercise(index, { sets })}
                />
              </li>
            );
          })}
        </ul>

        {day.exercises.length < MAX_EXERCISES_PER_DAY && (
          <button type="button" className={styles.add} onClick={() => setPicking(true)}>
            + Add exercise
          </button>
        )}
      </section>

      {planId && (
        <div className={styles.deletePlan}>
          {remove.isError && (
            <p className={styles.error} role="alert">
              Could not delete the plan. Check the connection and try again.
            </p>
          )}
          <button
            type="button"
            className={`${styles.small} ${styles.danger}`}
            disabled={remove.isPending || save.isPending}
            onClick={() => removePlan(planId)}
          >
            {remove.isPending ? "Deleting…" : "Delete plan"}
          </button>
        </div>
      )}

      <div className={styles.saveBar}>
        {save.isError && (
          <p className={styles.error} role="alert">
            Could not save the plan. Check the connection and try again.
          </p>
        )}
        <button type="button" className={styles.save} disabled={save.isPending} onClick={onSave}>
          {save.isPending ? "Saving…" : "Save plan"}
        </button>
      </div>

      {picking && (
        <ExercisePicker
          exercises={exercisesQuery.data}
          isError={exercisesQuery.isError}
          onPick={addExercise}
          onClose={() => setPicking(false)}
        />
      )}
    </main>
  );
}

export default PlanEditorForm;
