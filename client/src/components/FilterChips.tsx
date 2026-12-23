import { formatLabel } from "../lib/labels.ts";
import styles from "./FilterChips.module.css";

interface Props<T extends string> {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (value: T | null) => void;
}

// A horizontally scrollable row of pills. At most one is selected; "All" clears it.
function FilterChips<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div className={styles.row} role="group" aria-label={label}>
      <button
        type="button"
        className={value === null ? `${styles.chip} ${styles.selected}` : styles.chip}
        aria-pressed={value === null}
        onClick={() => onChange(null)}
      >
        All
      </button>
      {options.map((option) => (
        <button
          key={option}
          type="button"
          className={value === option ? `${styles.chip} ${styles.selected}` : styles.chip}
          aria-pressed={value === option}
          onClick={() => onChange(option)}
        >
          {formatLabel(option)}
        </button>
      ))}
    </div>
  );
}

export default FilterChips;
