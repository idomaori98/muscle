import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router";
import { fetchPlans, setActivePlan } from "../api.ts";
import screen from "../components/Screen.module.css";
import styles from "./PlansScreen.module.css";

function PlansScreen() {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["plans"],
    queryFn: fetchPlans,
    retry: 1,
  });

  const queryClient = useQueryClient();
  const activate = useMutation({
    mutationFn: setActivePlan,
    // Load the list again, so the label always shows what the server saved. Returning the
    // promise keeps the buttons disabled until the new list is here.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["plans"] }),
  });

  return (
    <main className={screen.screen}>
      <div className={styles.header}>
        <h1>My plans</h1>
        {/* With no plans, the empty state below has its own button. */}
        {data && data.length > 0 && (
          <Link to="/plans/new" className={styles.button}>
            New plan
          </Link>
        )}
      </div>

      {isPending && <p className={screen.muted}>Loading…</p>}

      {isError && (
        <div>
          <p>Could not load the plans.</p>
          <button type="button" className={styles.buttonOutline} onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}

      {data && data.length === 0 && (
        <div className={styles.empty}>
          <p className={screen.muted}>You have no plans yet.</p>
          <Link to="/plans/new" className={styles.button}>
            Create your first plan
          </Link>
        </div>
      )}

      {activate.isError && (
        <p role="alert">Could not change the active plan. Check your connection and try again.</p>
      )}

      {data && data.length > 0 && (
        <ul className={styles.list}>
          {data.map((plan) => (
            <li key={plan.id} className={styles.row}>
              {/* The button is next to the link, not inside it: tapping it must not open the plan. */}
              <Link to={`/plans/${plan.id}`} className={styles.item}>
                <span className={styles.name}>{plan.name}</span>
                <span className={screen.muted}>
                  {plan.dayCount} {plan.dayCount === 1 ? "day" : "days"}
                </span>
              </Link>
              {plan.isActive ? (
                <span className={styles.active}>Active</span>
              ) : (
                <button
                  type="button"
                  className={styles.activate}
                  aria-label={`Set active: ${plan.name}`}
                  disabled={activate.isPending}
                  onClick={() => activate.mutate(plan.id)}
                >
                  {activate.isPending && activate.variables === plan.id ? "Setting…" : "Set active"}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}

export default PlansScreen;
