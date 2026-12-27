// Saving the plan changes that the coach proposes. Nothing here touches the plan itself.
import type { PlanChange } from "@training/shared";
import { and, eq } from "drizzle-orm";
import { db } from "./db.js";
import { planProposals, plans } from "./schema.js";

export interface NewProposal {
  planId: string;
  // The plan's `updatedAt` as it was read when the changes were checked.
  planUpdatedAt: Date;
  changes: PlanChange[];
  reason: string;
}

// Saves a proposal that waits for the user. An earlier one still waiting for the same plan becomes
// outdated. Returns whether there was one, or null if this user has no such plan.
export async function createProposal(
  userId: string,
  proposal: NewProposal,
): Promise<{ replacedEarlier: boolean } | null> {
  return db.transaction(async (tx) => {
    // The lock makes two proposals for one plan wait for each other. Without it both could find
    // nothing to replace, and the second would break the rule of one waiting proposal.
    const [plan] = await tx
      .select({ id: plans.id })
      .from(plans)
      .where(and(eq(plans.id, proposal.planId), eq(plans.userId, userId)))
      .for("update");
    if (!plan) return null;

    const replaced = await tx
      .update(planProposals)
      .set({ status: "outdated", decidedAt: new Date() })
      .where(and(eq(planProposals.planId, plan.id), eq(planProposals.status, "pending")))
      .returning({ id: planProposals.id });
    await tx.insert(planProposals).values({ userId, ...proposal });
    return { replacedEarlier: replaced.length > 0 };
  });
}
