import { planInputSchema } from "@training/shared";
import { Router } from "express";
import { z } from "zod";
import { getCurrentUserId } from "../current-user.js";
import { createPlan, findUnknownExerciseIds, getPlan, listPlans, replacePlan } from "../plan-store.js";

const idParam = z.uuid();

export const plansRouter = Router();

// GET /plans: the user's plans (id, name, number of days), newest first.
plansRouter.get("/", async (req, res) => {
  try {
    res.json({ plans: await listPlans(getCurrentUserId(req)) });
  } catch (error) {
    console.error("Listing plans failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// GET /plans/:id: one whole plan, with its days and exercises in order.
plansRouter.get("/:id", async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid plan id" });
    return;
  }
  try {
    const plan = await getPlan(getCurrentUserId(req), id.data);
    if (!plan) {
      res.status(404).json({ error: "Plan not found" });
      return;
    }
    res.json({ plan });
  } catch (error) {
    console.error("Reading plan failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /plans: create a whole plan from one nested body. The owner is never read from
// the body; it comes from getCurrentUserId.
plansRouter.post("/", async (req, res) => {
  const parsed = planInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid plan", issues: parsed.error.issues });
    return;
  }

  try {
    const exerciseIds = parsed.data.days.flatMap((day) => day.exercises.map((e) => e.exerciseId));
    const unknown = await findUnknownExerciseIds(exerciseIds);
    if (unknown.length > 0) {
      res.status(400).json({ error: "Unknown exercise ids", exerciseIds: unknown });
      return;
    }
    const plan = await createPlan(getCurrentUserId(req), parsed.data);
    res.status(201).json({ plan });
  } catch (error) {
    console.error("Creating plan failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// PUT /plans/:id: replace the whole plan (name, days, exercises) with the body. The
// editor sends the full plan on every save, so there are no partial updates to merge.
plansRouter.put("/:id", async (req, res) => {
  const id = idParam.safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid plan id" });
    return;
  }
  const parsed = planInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid plan", issues: parsed.error.issues });
    return;
  }

  try {
    const exerciseIds = parsed.data.days.flatMap((day) => day.exercises.map((e) => e.exerciseId));
    const unknown = await findUnknownExerciseIds(exerciseIds);
    if (unknown.length > 0) {
      res.status(400).json({ error: "Unknown exercise ids", exerciseIds: unknown });
      return;
    }
    const plan = await replacePlan(getCurrentUserId(req), id.data, parsed.data);
    if (!plan) {
      res.status(404).json({ error: "Plan not found" });
      return;
    }
    res.json({ plan });
  } catch (error) {
    console.error("Updating plan failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});
