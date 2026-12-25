import { MAX_EXERCISES_PER_DAY, workoutInputSchema } from "@training/shared";
import { Router } from "express";
import { z } from "zod";
import { getCurrentUserId } from "../current-user.js";
import { findUnknownExerciseIds } from "../plan-store.js";
import { getLastSets, saveWorkout } from "../workout-store.js";

export const workoutsRouter = Router();

// `?exerciseIds=<id>,<id>`: one request for all the exercises of a day.
const lastSetsQuery = z.object({
  exerciseIds: z
    .string()
    .transform((value) => value.split(","))
    .pipe(z.array(z.uuid()).max(MAX_EXERCISES_PER_DAY)),
});

// GET /workouts/last-sets: the grey "last time" numbers of the workout screen.
workoutsRouter.get("/last-sets", async (req, res) => {
  const parsed = lastSetsQuery.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query", issues: parsed.error.issues });
    return;
  }

  try {
    const lastSets = await getLastSets(getCurrentUserId(req), parsed.data.exerciseIds);
    res.json({ lastSets });
  } catch (error) {
    console.error("Reading last sets failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /workouts: save one finished workout. The client creates the id and may send the
// same workout again, so the answer is 200 both times and not 201 for the first.
workoutsRouter.post("/", async (req, res) => {
  const parsed = workoutInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid workout", issues: parsed.error.issues });
    return;
  }

  try {
    const unknown = await findUnknownExerciseIds(parsed.data.exercises.map((e) => e.exerciseId));
    if (unknown.length > 0) {
      res.status(400).json({ error: "Unknown exercise ids", exerciseIds: unknown });
      return;
    }
    const saved = await saveWorkout(getCurrentUserId(req), parsed.data);
    if (!saved) {
      res.status(409).json({ error: "Workout id already in use" });
      return;
    }
    res.json({ id: parsed.data.id });
  } catch (error) {
    console.error("Saving workout failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});
