import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AddChange,
  PlanChange,
  PlanProposal,
  ReplaceChange,
  SetsChange,
} from "@training/shared";
import { Link } from "react-router";
import { type Decision, decideProposal, fetchProposals, type WaitingProposals } from "../api.ts";
import { describeSet, proposalsKey } from "../lib/proposals.ts";
import ProposalCard from "./ProposalCard.tsx";
import ProposedPlanDays from "./ProposedPlanDays.tsx";
import styles from "./Proposals.module.css";
import screen from "./Screen.module.css";

// What the coach proposed and the user did not decide on yet: a whole new plan, and changes to plans. They
// come from the server and not from the coach's answer, so they are still here after leaving the screen.
function Proposals() {
  const queryClient = useQueryClient();
  const { data, isError, refetch } = useQuery({
    queryKey: proposalsKey,
    queryFn: fetchProposals,
    retry: 1,
  });

  const decide = useMutation({
    // By default a mutation waits silently while offline. An approval should not run later.
    networkMode: "always",
    // `done` is what to say when it succeeds.
    mutationFn: ({ id, decision }: { id: string; decision: Decision; done: string }) =>
      decideProposal(id, decision),
    onSuccess: (_result, { id }) => {
      // Whatever the answer was, this one does not wait any more.
      queryClient.setQueryData<WaitingProposals>(
        proposalsKey,
        (old) =>
          old && {
            proposals: old.proposals.filter((proposal) => proposal.id !== id),
            newPlan: old.newPlan?.id === id ? null : old.newPlan,
          },
      );
      // Any cached copy of the plan is out of date now.
      queryClient.removeQueries({ queryKey: ["plan"] });
      queryClient.invalidateQueries({ queryKey: ["plans"] });
    },
  });

  // The mutation is shared, so an error or "saving" belongs to the card that was tapped.
  function stateOf(id: string) {
    const mine = decide.variables?.id === id;
    return {
      saving: decide.isPending && mine ? decide.variables.decision : null,
      disabled: decide.isPending,
      failed: decide.isError && mine,
    };
  }

  function decideOnChange(proposal: PlanProposal, decision: Decision) {
    const { id } = proposal;
    if (decision === "reject") {
      decide.mutate({ id, decision, done: "Rejected. Your plan stays as it was." });
      return;
    }
    // Asked again only when more than exercises is deleted. An approval cannot be undone.
    const deleted = describeDeleted(proposal);
    if (deleted && !window.confirm(`Delete ${deleted}? This cannot be undone.`)) return;
    const done = deletesPlan(proposal)
      ? "Approved. The plan is deleted."
      : "Approved. Your plan is updated.";
    decide.mutate({ id, decision, done });
  }

  const newPlan = data?.newPlan;
  return (
    <>
      {newPlan && (
        <ProposalCard
          title={
            <>
              New plan: <bdi>{newPlan.plan.name}</bdi>
            </>
          }
          reason={newPlan.plan.reason}
          {...stateOf(newPlan.id)}
          onDecide={(decision) =>
            decide.mutate({
              id: newPlan.id,
              decision,
              done:
                decision === "approve"
                  ? "Approved. The plan is in your plans."
                  : "Rejected. No plan was created.",
            })
          }
        >
          <ProposedPlanDays plan={newPlan.plan} />
        </ProposalCard>
      )}

      {data?.proposals.map((proposal) => {
        const deleted = describeDeleted(proposal);
        return (
          <ProposalCard
            key={proposal.id}
            title={`Proposed change to ${proposal.planName}`}
            reason={proposal.reason}
            {...stateOf(proposal.id)}
            onDecide={(decision) => decideOnChange(proposal, decision)}
          >
            {/* The list never changes, so the index is a safe key. */}
            {proposal.changes.map((change, index) => (
              <Change key={index} change={change} />
            ))}
            {deleted && (
              <p className={styles.warning}>
                No exercises are left there, so approving also deletes {deleted}. Past workouts are kept.
              </p>
            )}
          </ProposalCard>
        );
      })}

      {/* Always on the page, so a screen reader announces the result when it appears. */}
      <p role="status" className={styles.result}>
        {decide.isSuccess &&
          (decide.data === "out-of-date"
            ? "This proposal is out of date, so nothing was done now. Ask the coach again if you still want it."
            : decide.variables.done)}
        {decide.isSuccess && decide.data !== "out-of-date" && decide.data.createdPlanId && (
          <>
            {" "}
            <Link to={`/plans/${decide.data.createdPlanId}`} className={styles.link}>
              Open the plan
            </Link>
          </>
        )}
      </p>

      {isError && !data && (
        <div>
          <p>Could not check for proposals.</p>
          <button type="button" className={styles.retry} onClick={() => refetch()}>
            Retry
          </button>
        </div>
      )}
    </>
  );
}

const deletesPlan = (proposal: PlanProposal) =>
  proposal.changes.some((change) => change.kind === "remove-plan");

// What is deleted besides exercises, such as "the day Pull", or null.
function describeDeleted(proposal: PlanProposal) {
  if (deletesPlan(proposal)) return `the whole plan "${proposal.planName}"`;
  const days = proposal.changes.flatMap((change) =>
    change.kind === "remove-day" ? [`"${change.dayName}"`] : [],
  );
  if (days.length === 0) return null;
  return `${days.length === 1 ? "the day" : "the days"} ${days.join(", ")}`;
}

function Change({ change }: { change: PlanChange }) {
  switch (change.kind) {
    case "sets":
      return <ChangedSets change={change} />;
    case "replace":
    case "add":
      return <NewExercise change={change} />;
    case "remove":
      return (
        <p className={styles.removed}>
          <del className={styles.replaced}>{change.exerciseName}</del>
          <span className={styles.changed}>Removed</span>{" "}
          <span className={screen.muted}>· {change.dayName}</span>
        </p>
      );
    // Shown together as one warning, under all the changes.
    case "remove-day":
    case "remove-plan":
      return null;
  }
}

// One exercise, set by set, before and after.
function ChangedSets({ change }: { change: SetsChange }) {
  const rows = Math.max(change.before.length, change.after.length);
  return (
    <table className={styles.sets}>
      <caption className={styles.exercise}>
        {change.exerciseName} <span className={screen.muted}>· {change.dayName}</span>
      </caption>
      <thead>
        <tr>
          <th scope="col">Set</th>
          <th scope="col">Now</th>
          <th scope="col">New</th>
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, index) => {
          const [setBefore, setAfter] = [change.before[index], change.after[index]];
          const before = setBefore && describeSet(setBefore);
          const after = setAfter && describeSet(setAfter);
          return (
            <tr key={index}>
              <th scope="row">{index + 1}</th>
              <td className={screen.muted}>{before ?? "None"}</td>
              {/* Only what really changes stands out. */}
              <td className={before === after ? screen.muted : styles.changed}>
                {after ?? "Removed"}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

// An added exercise with its place in the day, or one that replaces another, which is crossed out.
// The sets of the old one are not shown, because weights of two different exercises cannot be compared.
function NewExercise({ change }: { change: ReplaceChange | AddChange }) {
  return (
    <>
      <table className={styles.sets}>
        <caption className={styles.exercise}>
          {change.kind === "replace" && (
            <del className={styles.replaced}>{change.exerciseName}</del>
          )}
          {change.newExerciseName} <span className={screen.muted}>· {change.dayName}</span>
          {change.kind === "add" && (
            <span className={styles.place}>
              {change.afterExerciseName ? `Added after ${change.afterExerciseName}` : "Added first"}
            </span>
          )}
        </caption>
        <thead>
          <tr>
            <th scope="col">Set</th>
            <th scope="col">New</th>
          </tr>
        </thead>
        <tbody>
          {change.after.map((set, index) => (
            <tr key={index}>
              <th scope="row">{index + 1}</th>
              <td className={styles.changed}>{describeSet(set)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {change.weightIsEstimate && (
        <p className={styles.estimate}>
          You have not logged {change.newExerciseName} yet, so the weight is an estimate. Check it
          before you approve.
        </p>
      )}
    </>
  );
}

export default Proposals;
