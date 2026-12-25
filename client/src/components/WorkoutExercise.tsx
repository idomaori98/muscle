import { MAX_SETS_PER_EXERCISE } from "@training/shared";
import {
  addSet,
  boxProblem,
  type WorkoutDraftExercise,
  type WorkoutDraftSet,
} from "../lib/workout-draft.ts";
import screen from "./Screen.module.css";
import styles from "./WorkoutExercise.module.css";

interface Props {
  value: WorkoutDraftExercise;
  // True after a tap on Finish: also mark the empty boxes that have nothing to repeat.
  showMissing: boolean;
  onChange: (value: WorkoutDraftExercise) => void;
}

// One exercise of the workout: a row per set, with last time's numbers in grey.
function WorkoutExercise({ value, showMissing, onChange }: Props) {
  // For example "100 kg × 5, 90 kg × 8".
  const target = value.plannedSets
    .map((set) => (set.weight === null ? `${set.reps} reps` : `${set.weight} kg × ${set.reps}`))
    .join(", ");

  function updateSet(key: string, patch: Partial<WorkoutDraftSet>) {
    onChange({
      ...value,
      sets: value.sets.map((set) => (set.key === key ? { ...set, ...patch } : set)),
    });
  }

  // A wrong number is shown at once, a missing one only after the user tried to finish.
  function shownProblem(set: WorkoutDraftSet, name: "weight" | "reps") {
    const problem = boxProblem(set, name, value.weightRequired);
    return problem === "missing" && !showMissing ? null : problem;
  }

  function field(set: WorkoutDraftSet, name: "weight" | "reps", label: string, grey: string) {
    const invalid = shownProblem(set, name) !== null;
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

  const problems = value.sets.flatMap((set) => [
    shownProblem(set, "weight"),
    shownProblem(set, "reps"),
  ]);

  return (
    <section className={styles.exercise}>
      <h2 className={styles.name}>{value.name}</h2>
      <p className={`${styles.target} ${screen.muted}`}>
        Plan: {target}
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
            {field(set, "reps", `Set ${index + 1} reps`, set.greyReps?.toString() ?? "–")}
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

      {problems.includes("missing") && (
        <p className={styles.error} role="alert">
          Fill in the marked boxes, or remove the sets you did not do.
        </p>
      )}
      {problems.includes("invalid") && (
        <p className={styles.error} role="alert">
          Weight: {value.weightRequired ? "above 0" : "0"} up to 1000, up to 2 decimals. Reps: a whole
          number, 1 or more.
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
