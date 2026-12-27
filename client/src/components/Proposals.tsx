import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  AddChange,
  PlanChange,
  PlannedSetInput,
  PlanProposal,
  ReplaceChange,
  SetsChange,
} from "@training/shared";
import { decideProposal, fetchProposals } from "../api.ts";
import { proposalsKey } from "../lib/proposals.ts";
import styles from "./Proposals.module.css";
import screen from "./Screen.module.css";

// The plan changes that the coach proposed and the user did not decide on yet. They come from the
// server and not from the coach's answer, so they are still here after leaving the screen.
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
    mutationFn: ({ proposal, decision }: { proposal: PlanProposal; decision: "approve" | "reject" }) =>
      decideProposal(proposal.id, decision),
    onSuccess: (_result, { proposal: { id } }) => {
      // Whatever the answer was, this one does not wait any more.
      queryClient.setQueryData<PlanProposal[]>(proposalsKey, (old) =>
        old?.filter((proposal) => proposal.id !== id),
      );
      // Any cached copy of the plan is out of date now.
      queryClient.removeQueries({ queryKey: ["plan"] });
      queryClient.invalidateQueries({ queryKey: ["plans"] });
    },
  });

  function approve(proposal: PlanProposal) {
    // Asked again only when more than exercises is deleted. An approval cannot be undone.
    const deleted = describeDeleted(proposal);
    if (deleted && !window.confirm(`Delete ${deleted}? This cannot be undone.`)) return;
    decide.mutate({ proposal, decision: "approve" });
  }

  return (
    <>
      {data?.map((proposal) => {
        // The mutation is shared, so an error or "saving" belongs to the card that was tapped.
        const mine = decide.variables?.proposal.id === proposal.id;
        const saving = decide.isPending && mine;
        const deleted = describeDeleted(proposal);
        return (
          <section key={proposal.id} className={styles.card}>
            <h2 className={styles.title}>Proposed change to {proposal.planName}</h2>
            {proposal.reason && (
              <p dir="auto" className={screen.muted}>
                {proposal.reason}
              </p>
            )}
            {/* The list never changes, so the index is a safe key. */}
            {proposal.changes.map((change, index) => (
              <Change key={index} change={change} />
            ))}
            {deleted && (
              <p className={styles.warning}>
                No exercises are left there, so approving also deletes {deleted}. Past workouts are kept.
              </p>
            )}

            {decide.isError && mine && (
              <p role="alert" className={styles.error}>
                Could not save your decision. Check your connection and try again.
              </p>
            )}
            <div className={styles.actions}>
              <button
                type="button"
                className={styles.reject}
                disabled={decide.isPending}
                onClick={() => decide.mutate({ proposal, decision: "reject" })}
              >
                {saving && decide.variables.decision === "reject" ? "Rejecting…" : "Reject"}
              </button>
              <button
                type="button"
                className={styles.approve}
                disabled={decide.isPending}
                onClick={() => approve(proposal)}
              >
                {saving && decide.variables.decision === "approve" ? "Approving…" : "Approve"}
              </button>
            </div>
          </section>
        );
      })}

      {/* Always on the page, so a screen reader announces the result when it appears. */}
      <p role="status" className={styles.result}>
        {decide.isSuccess &&
          (decide.data === "out-of-date"
            ? "This proposal is out of date, so nothing was done now. Ask the coach again if you still want the change."
            : decide.variables.decision === "approve"
              ? deletesPlan(decide.variables.proposal)
                ? "Approved. The plan is deleted."
                : "Approved. Your plan is updated."
              : "Rejected. Your plan stays as it was.")}
      </p>

      {isError && !data && (
        <div>
          <p>Could not check for proposed changes.</p>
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
          const before = describeSet(change.before[index]);
          const after = describeSet(change.after[index]);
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

// "80 kg × 5", or "8 reps" with no added weight.
function describeSet(set: PlannedSetInput | undefined) {
  if (!set) return undefined;
  if (set.weight) return `${set.weight} kg × ${set.reps}`;
  return `${set.reps} ${set.reps === 1 ? "rep" : "reps"}`;
}

export default Proposals;
