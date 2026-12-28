import type { PlannedSetInput, ProposedExercise, ProposedPlan } from "@training/shared";
import { describeSet, describeSetList } from "../lib/proposals.ts";
import styles from "./ProposedPlanDays.module.css";

// The whole new plan, open, with one line for each exercise, so that nothing is approved without being seen.
function ProposedPlanDays({ plan }: { plan: ProposedPlan }) {
  const hasEstimates = plan.days.some((day) =>
    day.exercises.some((exercise) => exercise.weightIsEstimate),
  );
  return (
    <>
      {/* Before the plan, because it explains a mark on many lines. */}
      {hasEstimates && (
        <p className={styles.note}>
          You have not logged the exercises marked <span className={styles.estimate}>estimate</span>, so
          check their weights before you approve.
        </p>
      )}
      {/* The plan never changes, so the index is a safe key. */}
      {plan.days.map((day, index) => (
        <div key={index} className={styles.day}>
          <h3 dir="auto" className={styles.dayName}>
            {day.name}
          </h3>
          <ul className={styles.exercises}>
            {day.exercises.map((exercise, place) => (
              <Exercise key={place} exercise={exercise} />
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

function Exercise({ exercise }: { exercise: ProposedExercise }) {
  return (
    <li className={styles.exercise}>
      <span>{exercise.exerciseName}</span>
      <span className={styles.sets}>
        {describeSets(exercise.sets)}
        {exercise.weightIsEstimate && <span className={styles.estimate}> estimate</span>}
      </span>
      {exercise.heavierThan && (
        <span className={styles.heavy}>
          May be too heavy. Your best recent sets: {describeSetList(exercise.heavierThan)}
        </span>
      )}
    </li>
  );
}

// "3 sets of 80 kg × 5". The coach plans the same weight and reps for all the sets of an exercise.
const describeSets = (sets: PlannedSetInput[]) =>
  `${sets.length} ${sets.length === 1 ? "set" : "sets"} of ${describeSet(sets[0]!)}`;

export default ProposedPlanDays;
