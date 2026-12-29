import {
  type CoachConversation,
  type CoachReply,
  coachQuestionSchema,
  type MemoryChange,
  type MemoryList,
  undoMemoryChangeSchema,
} from "@training/shared";
import { Router } from "express";
import { z } from "zod";
import { askCoach, explainCoachError, MAX_EARLIER_TURNS } from "../coach.js";
import { coachDataFor } from "../coach-data.js";
import { countQuestion, giveBackQuestion } from "../coach-usage-store.js";
import {
  endConversation,
  getCurrentConversationId,
  getCurrentTurns,
  getLastTurns,
  saveTurn,
} from "../conversation-store.js";
import { getCurrentUserId } from "../current-user.js";
import { deleteMemory, listMemories, undoMemoryChange } from "../memory-store.js";

export const coachRouter = Router();

// GET /coach/conversation: the current conversation, so it is still there after leaving the screen.
coachRouter.get("/conversation", async (req, res) => {
  try {
    const conversation: CoachConversation = { turns: await getCurrentTurns(getCurrentUserId(req)) };
    res.json(conversation);
  } catch (error) {
    console.error("Reading the coach conversation failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /coach/conversation/end: "New chat". The next question starts another conversation.
coachRouter.post("/conversation/end", async (req, res) => {
  try {
    await endConversation(getCurrentUserId(req));
    res.status(204).end();
  } catch (error) {
    console.error("Ending the coach conversation failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /coach/ask: the next question in the current conversation, for which the model may read the plans
// and workouts of the logged-in user. The question is saved together with its answer.
coachRouter.post("/ask", async (req, res) => {
  const parsed = coachQuestionSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid question", issues: parsed.error.issues });
    return;
  }

  const userId = getCurrentUserId(req);

  // Counted before the model is called, and given back if there is no answer. Counting only after
  // it would let many questions sent at once all pass the limit.
  let day: string | null;
  try {
    day = await countQuestion(userId);
    if (!day) {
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
    const { question } = parsed.data;
    const conversationId = await getCurrentConversationId(userId);
    const earlier = conversationId ? await getLastTurns(conversationId, MAX_EARLIER_TURNS) : [];
    const { text, cut, modelCalls, usage, memoryChanges } = await askCoach(
      question,
      coachDataFor(userId),
      earlier,
    );
    // The size of the calls, to follow the cost. The question, the plans and the workouts are
    // private and not logged.
    console.log(`Coach: ${modelCalls} calls, ${usage.input} in, ${usage.output} out, ${usage.thinking} thinking`);
    // Only what was really saved, so that the user is never told about a fact that is not there.
    let savedChanges: MemoryChange[] = [];
    try {
      savedChanges = await saveTurn(userId, conversationId, { question, answer: text, cut }, memoryChanges);
    } catch (error) {
      // The answer is already here and paid for, so the user still gets it. The coach will not remember it.
      // Drizzle's error holds the question and the answer, which are private, so only the database's own
      // message is logged.
      const cause = error instanceof Error ? error.cause : undefined;
      console.error("Saving a coach turn failed:", cause instanceof Error ? cause.message : "unknown reason");
    }
    const reply: CoachReply = { answer: text, cut, memoryChanges: savedChanges };
    res.json(reply);
  } catch (error) {
    // 503 and not 500: our server is fine, the service behind it did not answer. All the
    // reasons (no key, over the limit, too slow) look the same to the user.
    console.error("Asking the coach failed:", explainCoachError(error));
    // Before the reply, because Vercel may stop the function right after it. If this fails too, the
    // question stays counted, and the user still gets the normal error.
    try {
      await giveBackQuestion(userId, day);
    } catch (giveBackError) {
      console.error("Giving back a coach question failed:", giveBackError);
    }
    res.status(503).json({ error: "The coach is not available" });
  }
});

// GET /coach/memories: everything that the coach remembers about the user, for the memory screen.
coachRouter.get("/memories", async (req, res) => {
  try {
    const list: MemoryList = { memories: await listMemories(getCurrentUserId(req)) };
    res.json(list);
  } catch (error) {
    console.error("Reading the coach's memory failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// DELETE /coach/memories/:id: the user deletes one fact. 204 also when it is already gone, so a second tap or a
// repeated request does no harm.
coachRouter.delete("/memories/:id", async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  if (!id.success) {
    res.status(400).json({ error: "Invalid memory id" });
    return;
  }
  try {
    await deleteMemory(getCurrentUserId(req), id.data);
    res.status(204).end();
  } catch (error) {
    console.error("Deleting a memory failed:", error);
    res.status(500).json({ error: "Internal error" });
  }
});

// POST /coach/memories/:id/undo: the user takes back one change that the coach made in its memory.
coachRouter.post("/memories/:id/undo", async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  const body = undoMemoryChangeSchema.safeParse(req.body);
  if (!id.success || !body.success) {
    res.status(400).json({ error: "Invalid undo request" });
    return;
  }
  try {
    const undone = await undoMemoryChange(getCurrentUserId(req), id.data, body.data.kind);
    if (undone) res.status(204).end();
    // 409: the request is fine, but it does not fit the state of things now.
    else res.status(409).json({ error: "The memory was changed since" });
  } catch (error) {
    // Drizzle's error can hold the fact, which is private.
    const cause = error instanceof Error ? error.cause : undefined;
    console.error("Undoing a memory change failed:", cause instanceof Error ? cause.message : "unknown reason");
    res.status(500).json({ error: "Internal error" });
  }
});
