import { MAX_EXERCISES_PER_DAY, workoutInputSchema } from "@training/shared";
import { Router } from "express";
import { z } from "zod";
import { getCurrentUserId } from "../current-user.js";
import { checkExercises } from "../exercise-checks.js";
import {
  deleteWorkout,
  getExerciseHistory,
  getLastSets,
  getWorkout,
  listWorkouts,
  saveWorkout,
} from "../workout-store.js";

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

// GET /workouts/exercise-history/:exerciseId: all the sessions of one exercise, for its chart.
// An exercise never done (or unknown) is an empty list.
workoutsRouter.get("/exercise-history/:exerciseId", async (req, res) => {
  const exerciseId = z.uuid().safeParse(req.params.exerciseId);
  if (!exerciseId.success) {
    res.status(400).json({ error: "Invalid exercise id" });
    return;
  }
  try {
    const sessions = await getExerciseHistory(getCurrentUserId(req), exerciseId.data);
    res.json({ sessions });
  } catch (error) {
    console.error("Reading exercise history failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// GET /workouts: the history list, newest first.
workoutsRouter.get("/", async (req, res) => {
  try {
    res.json({ workouts: await listWorkouts(getCurrentUserId(req)) });
  } catch (error) {
    console.error("Listing workouts failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// GET /workouts/:id: one saved workout. Declared after /last-sets, because Express takes
// the first route that matches and ":id" would also match "last-sets".
workoutsRouter.get("/:id", async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid workout id" });
    return;
  }
  try {
    const workout = await getWorkout(getCurrentUserId(req), id.data);
    if (!workout) {
      res.status(404).json({ error: "Workout not found" });
      return;
    }
    res.json({ workout });
  } catch (error) {
    console.error("Reading workout failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// DELETE /workouts/:id: remove a saved workout from the history.
workoutsRouter.delete("/:id", async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid workout id" });
    return;
  }
  try {
    if (!(await deleteWorkout(getCurrentUserId(req), id.data))) {
      res.status(404).json({ error: "Workout not found" });
      return;
    }
    res.status(204).end();
  } catch (error) {
    console.error("Deleting workout failed:", error);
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
    const problem = await checkExercises(
      parsed.data.exercises.map((e) => ({
        exerciseId: e.exerciseId,
        weights: e.sets.map((set) => set.weight),
      })),
    );
    if (problem) {
      res.status(400).json(problem);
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
