import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PlannedSetInput, PlanProposal, SetsChange } from "@training/shared";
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
    mutationFn: ({ id, decision }: { id: string; decision: "approve" | "reject" }) =>
      decideProposal(id, decision),
    onSuccess: (_result, { id }) => {
      // Whatever the answer was, this one does not wait any more.
      queryClient.setQueryData<PlanProposal[]>(proposalsKey, (old) =>
        old?.filter((proposal) => proposal.id !== id),
      );
      // Any cached copy of the plan is out of date now.
      queryClient.removeQueries({ queryKey: ["plan"] });
    },
  });

  return (
    <>
      {data?.map((proposal) => {
        // The mutation is shared, so an error or "saving" belongs to the card that was tapped.
        const mine = decide.variables?.id === proposal.id;
        const saving = decide.isPending && mine;
        return (
          <section key={proposal.id} className={styles.card}>
            <h2 className={styles.title}>Proposed change to {proposal.planName}</h2>
            <p dir="auto" className={screen.muted}>
              {proposal.reason}
            </p>
            {proposal.changes.map((change) => (
              <ChangedSets key={`${change.dayIndex}.${change.exerciseIndex}`} change={change} />
            ))}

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
                onClick={() => decide.mutate({ id: proposal.id, decision: "reject" })}
              >
                {saving && decide.variables.decision === "reject" ? "Rejecting…" : "Reject"}
              </button>
              <button
                type="button"
                className={styles.approve}
                disabled={decide.isPending}
                onClick={() => decide.mutate({ id: proposal.id, decision: "approve" })}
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
              ? "Approved. Your plan is updated."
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

// "80 kg × 5", or "8 reps" with no added weight.
function describeSet(set: PlannedSetInput | undefined) {
  if (!set) return undefined;
  if (set.weight) return `${set.weight} kg × ${set.reps}`;
  return `${set.reps} ${set.reps === 1 ? "rep" : "reps"}`;
}

export default Proposals;
