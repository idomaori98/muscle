import { MAX_SETS_PER_PLANNED_EXERCISE } from "@training/shared";
import type { DraftSet } from "../lib/draft-plan.ts";
import type { SetField } from "../lib/validate-draft.ts";
import styles from "./PlannedSets.module.css";

interface Props {
  sets: DraftSet[];
  // True for a bodyweight exercise, where the weight is only what is added.
  weightOptional: boolean;
  // One entry per set, in order.
  errors: Partial<Record<SetField, string>>[];
  onChange: (sets: DraftSet[]) => void;
}

// The planned sets of one exercise: a row per set with its weight and reps. The boxes are
// plain text (see DraftSet); the editor validates them and passes the messages in `errors`.
function PlannedSets({ sets, weightOptional, errors, onChange }: Props) {
  function update(index: number, patch: Partial<DraftSet>) {
    onChange(sets.map((set, i) => (i === index ? { ...set, ...patch } : set)));
  }

  function box(index: number, field: SetField, label: string, placeholder?: string) {
    return (
      <input
        className={errors[index]?.[field] ? `${styles.input} ${styles.invalid}` : styles.input}
        inputMode={field === "reps" ? "numeric" : "decimal"}
        aria-label={`Set ${index + 1} ${label}`}
        aria-invalid={errors[index]?.[field] ? true : undefined}
        placeholder={placeholder}
        value={sets[index]![field]}
        onChange={(event) => update(index, { [field]: event.target.value })}
      />
    );
  }

  // Each message once, so three empty weights do not repeat the same line.
  const messages = [...new Set(errors.flatMap((set) => [set.weight, set.reps]))].filter(Boolean);

  return (
    <div className={styles.sets}>
      <div className={styles.row} aria-hidden="true">
        <span className={styles.label}>Set</span>
        <span className={styles.label}>Weight (kg)</span>
        <span className={styles.label}>Reps</span>
      </div>
      {sets.map((_, index) => (
        <div key={index} className={styles.row}>
          <span className={styles.number}>{index + 1}</span>
          {box(index, "weight", "weight in kg", weightOptional ? "Bodyweight" : "Required")}
          {box(index, "reps", "reps")}
          <button
            type="button"
            className={styles.remove}
            aria-label={`Remove set ${index + 1}`}
            disabled={sets.length === 1}
            onClick={() => onChange(sets.filter((_, i) => i !== index))}
          >
            ✕
          </button>
        </div>
      ))}
      {messages.map((message) => (
        <p key={message} className={styles.error} role="alert">
          {message}
        </p>
      ))}
      {sets.length < MAX_SETS_PER_PLANNED_EXERCISE && (
        // A new set starts as a copy of the last one, so the same numbers are not retyped.
        <button type="button" className={styles.add} onClick={() => onChange([...sets, { ...sets.at(-1)! }])}>
          + Add set
        </button>
      )}
    </div>
  );
}

export default PlannedSets;
