import type { DraftExercise } from "../lib/draft-plan.ts";
import type { ExerciseField } from "../lib/validate-draft.ts";
import styles from "./PlannedExerciseFields.module.css";

interface Props {
  value: DraftExercise;
  errors: Partial<Record<ExerciseField, string>>;
  onChange: (patch: Partial<DraftExercise>) => void;
}

// The five numbers of a planned exercise. All are plain text boxes (see DraftExercise);
// the editor validates them and passes the messages in `errors`.
function PlannedExerciseFields({ value, errors, onChange }: Props) {
  function field(name: Exclude<ExerciseField, "workingWeight" | "weightStep">, label: string) {
    return (
      <label className={styles.field}>
        <span className={styles.label}>{label}</span>
        <input
          className={errors[name] ? `${styles.input} ${styles.invalid}` : styles.input}
          inputMode="numeric"
          value={value[name]}
          aria-invalid={errors[name] ? true : undefined}
          onChange={(event) => onChange({ [name]: event.target.value })}
        />
      </label>
    );
  }

  function weight(name: "workingWeight" | "weightStep", label: string, placeholder?: string) {
    return (
      <label className={styles.field}>
        <span className={styles.label}>{label}</span>
        <input
          className={errors[name] ? `${styles.input} ${styles.invalid}` : styles.input}
          inputMode="decimal"
          placeholder={placeholder}
          value={value[name]}
          aria-invalid={errors[name] ? true : undefined}
          onChange={(event) => onChange({ [name]: event.target.value })}
        />
      </label>
    );
  }

  // One message per row, so a long text does not squeeze the inputs.
  const messages = [errors.sets, errors.repMin, errors.repMax, errors.workingWeight, errors.weightStep];

  return (
    <div className={styles.fields}>
      {field("sets", "Sets")}
      {field("repMin", "Reps min")}
      {field("repMax", "Reps max")}
      {weight("workingWeight", "Weight (kg)", "Not set")}
      {weight("weightStep", "Step (kg)")}
      {messages
        .filter((message, index) => message && messages.indexOf(message) === index)
        .map((message) => (
          <p key={message} className={styles.error} role="alert">
            {message}
          </p>
        ))}
    </div>
  );
}

export default PlannedExerciseFields;
