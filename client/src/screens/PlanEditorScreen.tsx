import { useQuery } from "@tanstack/react-query";
import { type ReadyPlan, READY_PLANS } from "@training/shared";
import { Link, useParams, useSearchParams } from "react-router";
import { fetchExercises, fetchPlan } from "../api.ts";
import PlanEditorForm from "../components/PlanEditorForm.tsx";
import screen from "../components/Screen.module.css";
import { draftFromPlan, draftFromReadyPlan, emptyDraft } from "../lib/draft-plan.ts";

// /plans/new opens an empty editor, or with ?from=<slug> a copy of a ready-made plan;
// /plans/:id loads that plan first. The form itself
// only mounts once the data is here, so its state can start from the loaded plan.
function PlanEditorScreen() {
  const { id } = useParams();
  const [params] = useSearchParams();

  if (id) return <ExistingPlan id={id} />;
  const readyPlan = READY_PLANS.find((plan) => plan.slug === params.get("from"));
  if (readyPlan) return <CopiedPlan plan={readyPlan} />;
  return <PlanEditorForm initial={emptyDraft()} />;
}

// A ready-made plan names exercises by slug, so the library is needed to build the draft.
function CopiedPlan({ plan }: { plan: ReadyPlan }) {
  const { data, isError, refetch } = useQuery({
    queryKey: ["exercises"],
    queryFn: fetchExercises,
    retry: 1,
  });

  if (data) return <PlanEditorForm initial={draftFromReadyPlan(plan, data)} />;
  return (
    <main className={screen.screen}>
      {isError ? (
        <>
          <p>Could not load the exercises.</p>
          <button type="button" onClick={() => refetch()}>
            Retry
          </button>
        </>
      ) : (
        <p className={screen.muted}>Loading…</p>
      )}
    </main>
  );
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
