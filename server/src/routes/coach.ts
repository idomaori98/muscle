import { type CoachReply, coachQuestionSchema } from "@training/shared";
import { Router } from "express";
import { askCoach, explainCoachError } from "../coach.js";

export const coachRouter = Router();

// POST /coach/ask: one question, one answer. Nothing is saved.
coachRouter.post("/ask", async (req, res) => {
  const parsed = coachQuestionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid question", issues: parsed.error.issues });
    return;
  }

  try {
    const { text, cut, usage } = await askCoach(parsed.data.question);
    // The size of the call, to follow the cost. The question itself is private and not logged.
    console.log(`Coach: ${usage.input} in, ${usage.output} out, ${usage.thinking} thinking`);
    const reply: CoachReply = { answer: text, cut };
    res.json(reply);
  } catch (error) {
    // 503 and not 500: our server is fine, the service behind it did not answer. All the
    // reasons (no key, over the limit, too slow) look the same to the user.
    console.error("Asking the coach failed:", explainCoachError(error));
    res.status(503).json({ error: "The coach is not available" });
  }
});
