import { Router } from "express";
import type { Response } from "express";
import { z } from "zod";
import { getCurrentUserId } from "../current-user.js";
import {
  approveProposal,
  type Decision,
  getWaitingNewPlan,
  listPendingProposals,
  rejectProposal,
} from "../proposal-store.js";

const idParam = z.uuid();

// The coach's proposals. They are created only by its tool, so there is no POST for a new one, and the
// client cannot send the changes or the plan to write: it sends only which proposal the user decided on.
export const proposalsRouter = Router();

// GET /proposals: what waits for the user, the changes to plans (newest first) and the new plan, or null.
// Two fields, so an older client that is still open simply does not see the new plan.
proposalsRouter.get("/", async (req, res) => {
  try {
    const userId = getCurrentUserId(req);
    const [proposals, newPlan] = await Promise.all([
      listPendingProposals(userId),
      getWaitingNewPlan(userId),
    ]);
    res.json({ proposals, newPlan });
  } catch (error) {
    console.error("Listing proposals failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /proposals/:id/approve: write the changes to the plan, or create the new plan and return its id.
proposalsRouter.post("/:id/approve", async (req, res) => {
  await decide(req.params.id, res, (id) => approveProposal(getCurrentUserId(req), id));
});

// POST /proposals/:id/reject: nothing is written to the plans.
proposalsRouter.post("/:id/reject", async (req, res) => {
  await decide(req.params.id, res, (id) => rejectProposal(getCurrentUserId(req), id));
});

async function decide(param: string, res: Response, run: (id: string) => Promise<Decision>) {
  const id = idParam.safeParse(param);
  if (!id.success) {
    res.status(400).json({ error: "Invalid proposal id" });
    return;
  }
  try {
    const decision = await run(id.data);
    // 200 and not 201, because a repeated approval gets the same answer and creates nothing.
    if (typeof decision === "object") {
      res.json({ planId: decision.createdPlanId });
      return;
    }
    switch (decision) {
      case "done":
        res.status(204).end();
        return;
      case "not-found":
        res.status(404).json({ error: "Proposal not found" });
        return;
      // 409: the request is fine, but it does not fit the state of things now.
      case "plan-changed":
        res.status(409).json({ error: "The plan was changed after the proposal" });
        return;
      case "not-pending":
        res.status(409).json({ error: "The proposal is not waiting any more" });
        return;
    }
  } catch (error) {
    console.error("Deciding on a proposal failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
}
