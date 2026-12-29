import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { CoachConversation, MemoryChange } from "@training/shared";
import { undoMemoryChange } from "../api.ts";
import { conversationKeyOf } from "../lib/conversation.ts";
import { useCurrentUser } from "../lib/current-user.ts";
import styles from "./MemoryChanges.module.css";

const labels = {
  saved: "Saved to memory:",
  replaced: "Updated in memory:",
  removed: "Removed from memory:",
};

// What the coach changed in its memory because of one question, under its answer. The coach does it without
// asking, so the user always sees it and can take it back.
function MemoryChanges({ changes }: { changes: MemoryChange[] }) {
  const queryClient = useQueryClient();
  const conversationKey = conversationKeyOf(useCurrentUser().id);

  const undo = useMutation({
    // By default a mutation waits silently while offline. Here the user should see an error.
    networkMode: "always",
    mutationFn: undoMemoryChange,
    onSuccess: async (result, { id, kind }) => {
      // Stops a refetch that began before the undo, because it would bring the line back.
      await queryClient.cancelQueries({ queryKey: conversationKey });
      if (result === "undone") {
        queryClient.setQueryData<CoachConversation>(
          conversationKey,
          (old) =>
            old && {
              turns: old.turns.map((turn) => ({
                ...turn,
                memoryChanges: turn.memoryChanges?.filter((change) => change.id !== id || change.kind !== kind),
              })),
            },
        );
      }
      // An earlier change of the same fact may be possible to undo now.
      return queryClient.invalidateQueries({ queryKey: conversationKey });
    },
  });

  // After an undo it stays, to say so.
  if (changes.length === 0 && undo.isIdle) return null;
  return (
    <div className={styles.changes}>
      {changes.map((change) => (
        <div key={`${change.id} ${change.kind}`} className={styles.change}>
          {/* bdi: a fact in Hebrew does not turn around the English words next to it. */}
          <p className={styles.text}>
            {labels[change.kind]} <bdi>{change.fact}</bdi>
            {change.before !== undefined && (
              <>
                {" "}
                (before: <bdi>{change.before}</bdi>)
              </>
            )}
          </p>
          {change.canUndo && (
            <button
              type="button"
              className={styles.undo}
              aria-label={`Undo: ${labels[change.kind]} ${change.fact}`}
              disabled={undo.isPending}
              onClick={() => undo.mutate(change)}
            >
              Undo
            </button>
          )}
        </div>
      ))}
      {/* Always on the page, so a screen reader announces the result when it appears. */}
      <p role="status" className={styles.result}>
        {undo.isSuccess &&
          (undo.data === "undone" ? "Undone." : "The memory was changed since, so nothing was undone.")}
      </p>
      {undo.isError && (
        <p role="alert" className={styles.error}>
          Could not undo. Check your connection and try again.
        </p>
      )}
    </div>
  );
}

export default MemoryChanges;
