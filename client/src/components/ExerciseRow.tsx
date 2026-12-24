import type { Exercise } from "@training/shared";
import { formatLabel } from "../lib/labels.ts";
import screen from "./Screen.module.css";
import styles from "./ExerciseRow.module.css";

// One exercise: small photo, name, muscle and equipment. The caller supplies the
// wrapper (a list item in the library, a button in the picker).
function ExerciseRow({ exercise }: { exercise: Exercise }) {
  return (
    <div className={styles.row}>
      {/* The box is always drawn, so rows without a photo stay aligned. */}
      <div className={styles.thumb}>
        {exercise.images[0] && (
          <img src={`/${exercise.images[0]}`} alt="" width={96} height={64} loading="lazy" />
        )}
      </div>
      <div className={styles.text}>
        <span className={styles.name}>{exercise.name}</span>
        <span className={screen.muted}>
          {formatLabel(exercise.primaryMuscle)} · {formatLabel(exercise.equipment)}
        </span>
      </div>
    </div>
  );
}

export default ExerciseRow;
