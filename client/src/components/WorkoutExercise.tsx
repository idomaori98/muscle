import { MAX_SETS_PER_EXERCISE } from "@training/shared";
import {
  addSet,
  isInvalid,
  type WorkoutDraftExercise,
  type WorkoutDraftSet,
} from "../lib/workout-draft.ts";
import screen from "./Screen.module.css";
import styles from "./WorkoutExercise.module.css";

interface Props {
  value: WorkoutDraftExercise;
  onChange: (value: WorkoutDraftExercise) => void;
}

// One exercise of the workout: a row per set, with last time's numbers in grey.
function WorkoutExercise({ value, onChange }: Props) {
  const repRange =
    value.repMin === value.repMax ? `${value.repMin}` : `${value.repMin}–${value.repMax}`;

  function updateSet(key: string, patch: Partial<WorkoutDraftSet>) {
    onChange({
      ...value,
      sets: value.sets.map((set) => (set.key === key ? { ...set, ...patch } : set)),
    });
  }

  function field(set: WorkoutDraftSet, name: "weight" | "reps", label: string, grey: string) {
    const invalid = isInvalid(name, set[name]);
    return (
      <input
        className={invalid ? `${styles.input} ${styles.invalid}` : styles.input}
        inputMode={name === "weight" ? "decimal" : "numeric"}
        // The browser's own suggestions would cover the grey numbers.
        autoComplete="off"
        aria-label={label}
        aria-invalid={invalid ? true : undefined}
        placeholder={grey}
        value={set[name]}
        onChange={(event) => updateSet(set.key, { [name]: event.target.value })}
      />
    );
  }

  const hasInvalid = value.sets.some(
    (set) => isInvalid("weight", set.weight) || isInvalid("reps", set.reps),
  );

  return (
    <section className={styles.exercise}>
      <h2 className={styles.name}>{value.name}</h2>
      <p className={`${styles.target} ${screen.muted}`}>
        Plan: {value.plannedSets} {value.plannedSets === 1 ? "set" : "sets"}, {repRange} reps
        {value.lastSets.length === 0 && " · First time"}
      </p>

      {value.sets.length > 0 && (
        <div className={`${styles.row} ${styles.head}`} aria-hidden="true">
          <span>Set</span>
          <span>Weight (kg)</span>
          <span>Reps</span>
        </div>
      )}

      <ol className={styles.sets}>
        {value.sets.map((set, index) => (
          <li key={set.key} className={styles.row}>
            <span className={styles.number}>{index + 1}</span>
            {field(set, "weight", `Set ${index + 1} weight`, set.greyWeight?.toString() ?? "–")}
            {field(set, "reps", `Set ${index + 1} reps`, set.greyReps?.toString() ?? repRange)}
            <button
              type="button"
              className={styles.remove}
              aria-label={`Remove set ${index + 1}`}
              onClick={() =>
                onChange({ ...value, sets: value.sets.filter((item) => item.key !== set.key) })
              }
            >
              ✕
            </button>
          </li>
        ))}
      </ol>

      {value.sets.length === 0 && <p className={screen.muted}>No sets. This exercise is skipped.</p>}

      {hasInvalid && (
        <p className={styles.error} role="alert">
          Weight: 0 to 1000, up to 2 decimals. Reps: a whole number, 1 or more.
        </p>
      )}

      {value.sets.length < MAX_SETS_PER_EXERCISE && (
        <button type="button" className={styles.add} onClick={() => onChange(addSet(value))}>
          + Add set
        </button>
      )}
    </section>
  );
}

export default WorkoutExercise;
