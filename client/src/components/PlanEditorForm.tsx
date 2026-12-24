import { MAX_PLAN_DAYS } from "@training/shared";
import { useState } from "react";
import { Link } from "react-router";
import { moveItem } from "../lib/arrays.ts";
import { type DraftDay, type DraftPlan, newDraftDay } from "../lib/draft-plan.ts";
import screen from "./Screen.module.css";
import styles from "./PlanEditorForm.module.css";

// The editor's form: the plan name and the days, one day shown at a time (tabs).
// The whole plan is one piece of state, so a single save (step 8e) can send it at once.
function PlanEditorForm({ initial }: { initial: DraftPlan }) {
  const [name, setName] = useState(initial.name);
  const [days, setDays] = useState<DraftDay[]>(initial.days);
  const [selected, setSelected] = useState(0);

  const day = days[selected];

  function updateDayName(value: string) {
    setDays((previous) =>
      previous.map((item, index) => (index === selected ? { ...item, name: value } : item)),
    );
  }

  function addDay() {
    setDays((previous) => [...previous, newDraftDay(`Day ${previous.length + 1}`)]);
    setSelected(days.length);
  }

  function moveDay(delta: number) {
    setDays((previous) => moveItem(previous, selected, delta));
    setSelected(selected + delta);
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
            className={styles.small}
            disabled={selected === 0}
            onClick={() => moveDay(-1)}
          >
            ← Earlier
          </button>
          <button
            type="button"
            className={styles.small}
            disabled={selected === days.length - 1}
            onClick={() => moveDay(1)}
          >
            Later →
          </button>
          <button
            type="button"
            className={`${styles.small} ${styles.danger}`}
            disabled={days.length === 1}
            onClick={removeDay}
          >
            Delete day
          </button>
        </div>

        <p className={screen.muted}>
          {day.exercises.length === 0
            ? "No exercises yet. Adding them comes in the next step."
            : `${day.exercises.length} exercises`}
        </p>
      </section>
    </main>
  );
}

export default PlanEditorForm;
