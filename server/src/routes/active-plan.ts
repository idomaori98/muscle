import { activePlanInputSchema } from "@training/shared";
import { Router } from "express";
import { getCurrentUserId } from "../current-user.js";
import { setActivePlan } from "../plan-store.js";

export const activePlanRouter = Router();

// PUT /active-plan: choose the plan that "today's workout" follows, or null for none.
// PUT replaces a single value, so sending the same request twice gives the same result.
activePlanRouter.put("/", async (req, res) => {
  const parsed = activePlanInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid active plan", issues: parsed.error.issues });
    return;
  }

  try {
    const { planId } = parsed.data;
    const found = await setActivePlan(getCurrentUserId(req), planId);
    if (!found) {
      res.status(404).json({ error: "Plan not found" });
      return;
    }
    res.json({ activePlanId: planId });
  } catch (error) {
    console.error("Setting the active plan failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});
