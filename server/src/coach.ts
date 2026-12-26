// The only file that talks to Gemini: which model, what it is told, and one call to it.
import { GoogleGenAI } from "@google/genai";

// Cheap and fast, which is enough for a short answer. To try another model, change it here.
export const COACH_MODEL = "gemini-3.5-flash-lite";

// The standing instructions. They are sent again with every question, because the model
// remembers nothing between calls, so every word here costs a little each time.
export const COACH_INSTRUCTIONS = `You are the coach in Muscle, a strength-training app for experienced lifters.

- Answer questions about strength training: exercises, technique, programming, recovery and nutrition for training. For anything else, say in one sentence that you only help with training.
- Be short and practical: a few sentences, or a short list. Skip beginner basics unless asked.
- Reply in the language of the question. Write plain text, with no Markdown.
- You cannot see the user's plans, workouts or profile, and you cannot change anything in the app. Never invent them.
- You see only this one question, not earlier ones, and the user cannot reply to you. Do not ask questions back. If the answer depends on missing details, give a general answer and name the details to include when asking again.
- Do not give medical advice. If the user reports pain or an injury, suggest a different exercise and seeing a professional.
- If you are not sure, say so.`;

export interface CoachAnswer {
  text: string;
  // The answer was cut off by the length limit.
  cut: boolean;
  usage: { input: number; output: number; thinking: number };
}

// One question, one answer. It throws when there is no answer (no key, no connection, over
// the limit, refused), and the caller decides what the user sees.
export async function askCoach(question: string): Promise<CoachAnswer> {
  // Read here and not when the file loads, so a missing key fails only the coach. The rest of
  // the server must work without AI.
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set. Set it in server/.env (see docs/deployment.md).");
  }

  const interaction = await new GoogleGenAI({ apiKey }).interactions.create(
    {
      model: COACH_MODEL,
      system_instruction: COACH_INSTRUCTIONS,
      input: question,
      // By default Google keeps the question and answer so a later call can continue them.
      // Nothing continues here, so they are not kept for that.
      store: false,
      // The limit is a cap on the cost of one answer. It includes the thinking.
      generation_config: { max_output_tokens: 1024, thinking_level: "minimal" },
    },
    { timeout_ms: 20_000 },
  );

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error(`The model returned no text (status: ${interaction.status}).`);
  }
  return {
    text,
    cut: interaction.status === "incomplete",
    usage: {
      input: interaction.usage?.total_input_tokens ?? 0,
      output: interaction.usage?.total_output_tokens ?? 0,
      thinking: interaction.usage?.total_thought_tokens ?? 0,
    },
  };
}

// Why there was no answer, for the server's log. The SDK's error also holds the whole request
// and reply, which are long and private, so only the message and Google's explanation are used.
export function explainCoachError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return "body" in error ? `${error.message}\n${error.body}` : `${error.name}: ${error.message}`;
}
