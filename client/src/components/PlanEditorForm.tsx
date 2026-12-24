import { useQuery } from "@tanstack/react-query";
import { type Exercise, MAX_EXERCISES_PER_DAY, MAX_PLAN_DAYS } from "@training/shared";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { fetchExercises } from "../api.ts";
import { moveItem } from "../lib/arrays.ts";
import {
  type DraftDay,
  type DraftPlan,
  newDraftDay,
  newDraftExercise,
} from "../lib/draft-plan.ts";
import { EXERCISE_FIELDS, errorKey, validateExerciseFields } from "../lib/validate-draft.ts";
import ExercisePicker from "./ExercisePicker.tsx";
import PlannedExerciseFields from "./PlannedExerciseFields.tsx";
import { formatLabel } from "../lib/labels.ts";
import screen from "./Screen.module.css";
import styles from "./PlanEditorForm.module.css";

// The editor's form: the plan name and the days, one day shown at a time (tabs).
// The whole plan is one piece of state, so a single save (step 8e) can send it at once.
function PlanEditorForm({ initial }: { initial: DraftPlan }) {
  const [name, setName] = useState(initial.name);
  const [days, setDays] = useState<DraftDay[]>(initial.days);
  const [selected, setSelected] = useState(0);

  const [picking, setPicking] = useState(false);

  // The same cached list the Library uses. It gives the names for the planned exercises
  // (the plan only stores ids) and feeds the picker.
  const exercisesQuery = useQuery({ queryKey: ["exercises"], queryFn: fetchExercises, retry: 1 });
  const exercisesById = useMemo(
    () => new Map((exercisesQuery.data ?? []).map((exercise) => [exercise.id, exercise])),
    [exercisesQuery.data],
  );

  const day = days[selected];

  // The shared zod schema checks the numbers on every change, so a mistake shows at once.
  const errors = useMemo(() => validateExerciseFields({ name, days }), [name, days]);
  const dayHasErrors = (dayIndex: number) =>
    Object.keys(errors).some((key) => key.startsWith(`${dayIndex}.`));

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
          onChange={(event) => setName(event.target.value)}
        />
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
            onChange={(event) => updateDayName(event.target.value)}
          />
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

        {day.exercises.length === 0 && <p className={screen.muted}>No exercises in this day yet.</p>}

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
                <PlannedExerciseFields
                  value={planned}
                  errors={Object.fromEntries(
                    EXERCISE_FIELDS.map((field) => [field, errors[errorKey(dayIndex, index, field)]]),
                  )}
                  onChange={(patch) => updateExercise(index, patch)}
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
