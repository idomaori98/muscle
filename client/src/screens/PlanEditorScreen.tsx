import { useQuery } from "@tanstack/react-query";
import { Link, useParams } from "react-router";
import { fetchPlan } from "../api.ts";
import PlanEditorForm from "../components/PlanEditorForm.tsx";
import screen from "../components/Screen.module.css";
import { draftFromPlan, emptyDraft } from "../lib/draft-plan.ts";

// /plans/new opens an empty editor; /plans/:id loads that plan first. The form itself
// only mounts once the data is here, so its state can start from the loaded plan.
function PlanEditorScreen() {
  const { id } = useParams();

  if (!id) return <PlanEditorForm initial={emptyDraft()} />;
  return <ExistingPlan id={id} />;
}

function ExistingPlan({ id }: { id: string }) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: ["plan", id],
    queryFn: () => fetchPlan(id),
    retry: 1,
  });

  if (isPending) {
    return (
      <main className={screen.screen}>
        <p className={screen.muted}>Loading…</p>
      </main>
    );
  }

  if (isError) {
    return (
      <main className={screen.screen}>
        <p>Could not load the plan.</p>
        <button type="button" onClick={() => refetch()}>
          Retry
        </button>
      </main>
    );
  }

  if (data === null) {
    return (
      <main className={screen.screen}>
        <p>Plan not found.</p>
        <Link to="/plans">Back to plans</Link>
      </main>
    );
  }

  return <PlanEditorForm initial={draftFromPlan(data)} planId={id} />;
}

export default PlanEditorScreen;
