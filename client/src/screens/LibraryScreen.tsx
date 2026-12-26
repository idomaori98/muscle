import { useQuery } from "@tanstack/react-query";
import { EQUIPMENT, MUSCLES } from "@training/shared";
import { useMemo } from "react";
import { Link, useSearchParams } from "react-router";
import { fetchExercises } from "../api.ts";
import { useUserQuery } from "../components/AuthGates.tsx";
import ExerciseRow from "../components/ExerciseRow.tsx";
import FilterChips from "../components/FilterChips.tsx";
import screen from "../components/Screen.module.css";
import { filterExercises } from "../lib/filter-exercises.ts";
import styles from "./LibraryScreen.module.css";

// A value from the URL is only trusted if it is on the allowed list.
function pick<T extends string>(value: string | null, allowed: readonly T[]): T | null {
  return allowed.find((item) => item === value) ?? null;
}

function LibraryScreen() {
  // The filters live in the URL (/library?muscle=chest&q=press), so refresh and the
  // back button keep them, and a link can be shared.
  const [params, setParams] = useSearchParams();
  const muscle = pick(params.get("muscle"), MUSCLES);
  const equipment = pick(params.get("equipment"), EQUIPMENT);
  const q = params.get("q") ?? "";
  // `null` is a guest. While the answer is unknown, nothing extra is shown.
  const { data: user } = useUserQuery();

  function setParam(key: string, value: string | null) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      // Replace the history entry, so each keystroke is not a separate "back" step.
      { replace: true },
    );
  }

  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["exercises"],
    queryFn: fetchExercises,
    retry: 1,
  });

  const visible = useMemo(
    () => filterExercises(data ?? [], { muscle, equipment, q }),
    [data, muscle, equipment, q],
  );

  return (
    <main className={screen.screen}>
      <header className={styles.header}>
        <h1>Exercise library</h1>
        {user === null && (
          <Link to="/login" className={styles.login}>
            Log in
          </Link>
        )}
      </header>

      <div className={styles.filters}>
        <input
          className={styles.search}
          type="search"
          placeholder="Search exercises"
          aria-label="Search exercises"
          value={q}
          onChange={(event) => setParam("q", event.target.value || null)}
        />
        <FilterChips
          label="Muscle"
          options={MUSCLES}
          value={muscle}
          onChange={(value) => setParam("muscle", value)}
        />
        <FilterChips
          label="Equipment"
          options={EQUIPMENT}
          value={equipment}
          onChange={(value) => setParam("equipment", value)}
        />
      </div>

      {isPending && <p className={screen.muted}>Loading…</p>}

      {isError && (
        <div>
          <p>Could not load the exercises.</p>
          <button type="button" className={styles.retry} onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}

      {data && visible.length === 0 && <p className={screen.muted}>No exercises match.</p>}

      {visible.length > 0 && (
        <ul className={styles.list}>
          {visible.map((exercise) => (
            <li key={exercise.id} className={styles.item}>
              <ExerciseRow exercise={exercise} />
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default LibraryScreen;
