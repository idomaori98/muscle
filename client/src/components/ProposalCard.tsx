import type { ReactNode } from "react";
import type { Decision } from "../api.ts";
import styles from "./Proposals.module.css";
import screen from "./Screen.module.css";

interface ProposalCardProps {
  title: ReactNode;
  // The coach's explanation. May be empty.
  reason: string;
  // What is proposed.
  children: ReactNode;
  // The decision that is being saved for this card now, or null.
  saving: Decision | null;
  // Also while another card is being saved.
  disabled: boolean;
  failed: boolean;
  onDecide: (decision: Decision) => void;
}

// The frame of everything that waits for the user: a title, the reason, and Reject and Approve.
function ProposalCard({ title, reason, children, saving, disabled, failed, onDecide }: ProposalCardProps) {
  return (
    <section className={styles.card}>
      <h2 className={styles.title}>{title}</h2>
      {reason && (
        <p dir="auto" className={screen.muted}>
          {reason}
        </p>
      )}
      {children}

      {failed && (
        <p role="alert" className={styles.error}>
          Could not save your decision. Check your connection and try again.
        </p>
      )}
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.reject}
          disabled={disabled}
          onClick={() => onDecide("reject")}
        >
          {saving === "reject" ? "Rejecting…" : "Reject"}
        </button>
        <button
          type="button"
          className={styles.approve}
          disabled={disabled}
          onClick={() => onDecide("approve")}
        >
          {saving === "approve" ? "Approving…" : "Approve"}
        </button>
      </div>
    </section>
  );
}

export default ProposalCard;
