import { EQUIPMENT, type Equipment, type Exercise, MUSCLES, type Muscle } from "@training/shared";
import { useEffect, useMemo, useState } from "react";
import { filterExercises } from "../lib/filter-exercises.ts";
import ExerciseRow from "./ExerciseRow.tsx";
import FilterChips from "./FilterChips.tsx";
import screen from "./Screen.module.css";
import styles from "./ExercisePicker.module.css";

interface Props {
  exercises: Exercise[] | undefined;
  isError: boolean;
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
}

// A bottom sheet over the editor: the library's search and filters, and a tap on an
// exercise picks it. The filters are local state (not in the URL like the Library
// screen), because the sheet is temporary. The editor's form stays mounted underneath.
function ExercisePicker({ exercises, isError, onPick, onClose }: Props) {
  const [q, setQ] = useState("");
  const [muscle, setMuscle] = useState<Muscle | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const visible = useMemo(
    () => filterExercises(exercises ?? [], { muscle, equipment, q }),
    [exercises, muscle, equipment, q],
  );

  return (
    <div className={styles.backdrop} onClick={onClose}>
      <div
        className={styles.sheet}
        role="dialog"
        aria-modal="true"
        aria-label="Add exercise"
        onClick={(event) => event.stopPropagation()}
      >
        <div className={styles.header}>
          <h2 className={styles.title}>Add exercise</h2>
          <button type="button" className={styles.close} onClick={onClose}>
            Close
          </button>
        </div>

        <div className={styles.filters}>
          <input
            className={styles.search}
            type="search"
            placeholder="Search exercises"
            aria-label="Search exercises"
            value={q}
            onChange={(event) => setQ(event.target.value)}
          />
          <FilterChips label="Muscle" options={MUSCLES} value={muscle} onChange={setMuscle} />
          <FilterChips
            label="Equipment"
            options={EQUIPMENT}
            value={equipment}
            onChange={setEquipment}
          />
        </div>

        <div className={styles.list}>
          {!exercises && !isError && <p className={screen.muted}>Loading…</p>}
          {isError && <p>Could not load the exercises.</p>}
          {exercises && visible.length === 0 && <p className={screen.muted}>No exercises match.</p>}
          {visible.map((exercise) => (
            <button
              key={exercise.id}
              type="button"
              className={styles.option}
              onClick={() => onPick(exercise)}
            >
              <ExerciseRow exercise={exercise} />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export default ExercisePicker;
