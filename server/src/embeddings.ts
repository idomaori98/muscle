// Turns text into an embedding: a list of numbers that represents its meaning. Texts with a close meaning
// get close numbers, also when they use other words.
import { GoogleGenAI } from "@google/genai";
import { EMBEDDING_SIZE } from "./knowledge-schema.js";

// Numbers from two models cannot be compared. After a change here, run `knowledge:index` again.
export const EMBEDDING_MODEL = "gemini-embedding-2";

// The model has no setting for the kind of text. Google's docs ask to write it in the text itself, in one form for
// a document and another for a question, so that a question gets close to its answer and not to similar questions.
export const embedSection = (heading: string, content: string) => embed(`title: ${heading} | text: ${content}`, 20_000);
export const asQuestion = (question: string) => `task: question answering | query: ${question}`;
// It gets less time, because a user waits for it and the whole answer has 30 seconds.
export const embedQuestion = (question: string) => embed(asQuestion(question), 5_000);

async function embed(text: string, timeout: number): Promise<number[]> {
  // Read here and not when the file loads, so a missing key fails only what needs it.
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set. Set it in server/.env (see docs/deployment.md).");
  }
  const { embeddings } = await new GoogleGenAI({ apiKey }).models.embedContent({
    model: EMBEDDING_MODEL,
    // One text in a call: this model makes one embedding out of everything it gets.
    contents: text,
    config: { outputDimensionality: EMBEDDING_SIZE, httpOptions: { timeout } },
  });
  const values = embeddings?.[0]?.values;
  if (values?.length !== EMBEDDING_SIZE) {
    throw new Error(`Expected ${EMBEDDING_SIZE} numbers from ${EMBEDDING_MODEL}, and got ${values?.length ?? 0}.`);
  }
  return values;
}
