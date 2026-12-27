import { type CoachReply, coachQuestionSchema } from "@training/shared";
import { Router } from "express";
import { askCoach, explainCoachError } from "../coach.js";
import { coachDataFor } from "../coach-data.js";
import { countQuestion } from "../coach-usage-store.js";
import { getCurrentUserId } from "../current-user.js";

export const coachRouter = Router();

// POST /coach/ask: one question, one answer, for which the model may read the plans and
// workouts of the logged-in user. Only the number of questions is saved.
coachRouter.post("/ask", async (req, res) => {
  const parsed = coachQuestionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid question", issues: parsed.error.issues });
    return;
  }

  const userId = getCurrentUserId(req);

  // Counted before the model is called, and not given back if the call fails. Counting after
  // it would let many questions sent at once all pass the limit.
  try {
    if (!(await countQuestion(userId))) {
      res.status(429).json({ error: "Daily question limit reached" });
      return;
    }
  } catch (error) {
    // Without the counter there is no limit, so the model is not called.
    console.error("Counting a coach question failed:", error);
    res.status(500).json({ error: "Internal error" });
    return;
  }

  try {
    const { text, cut, modelCalls, usage } = await askCoach(
      parsed.data.question,
      coachDataFor(userId),
    );
    // The size of the calls, to follow the cost. The question, the plans and the workouts are
    // private and not logged.
    console.log(`Coach: ${modelCalls} calls, ${usage.input} in, ${usage.output} out, ${usage.thinking} thinking`);
    const reply: CoachReply = { answer: text, cut };
    res.json(reply);
  } catch (error) {
    // 503 and not 500: our server is fine, the service behind it did not answer. All the
    // reasons (no key, over the limit, too slow) look the same to the user.
    console.error("Asking the coach failed:", explainCoachError(error));
    res.status(503).json({ error: "The coach is not available" });
  }
});
