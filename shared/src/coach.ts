// A question to the coach (the agent). The server validates the request with this schema, and
// the screen can check its box with the same rules.
import { z } from "zod";
import type { MemoryChange } from "./memory.js";

// Every character sent to the model costs money, so this is also a cap on the cost.
export const MAX_QUESTION_LENGTH = 1000;

// How many questions one user can ask in a day (UTC). It caps the cost of one account.
export const DAILY_QUESTION_LIMIT = 20;

// The body of POST /coach/ask.
export const coachQuestionSchema = z.object({
  question: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
});

export type CoachQuestion = z.infer<typeof coachQuestionSchema>;

// The answer of POST /coach/ask.
export interface CoachReply {
  answer: string;
  // The answer reached the length limit and stops in the middle.
  cut: boolean;
  // What the coach saved, replaced or removed in its memory because of this question.
  memoryChanges: MemoryChange[];
}

// One question in a conversation and the coach's answer to it.
export interface CoachTurn {
  id: string;
  question: string;
  answer: string;
  // As in CoachReply. A change that was undone is not here any more.
  cut: boolean;
  memoryChanges: MemoryChange[];
}

// The answer of GET /coach/conversation: the current conversation, oldest first. Empty when the next
// question starts a new one.
export interface CoachConversation {
  turns: CoachTurn[];
}
