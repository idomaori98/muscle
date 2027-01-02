// The only file that asks the model for an answer: which model, what it is told, and the agent loop.
import { GoogleGenAI, type Interactions } from "@google/genai";
import type { CoachTurn } from "@training/shared";
import {
  describeMemories,
  FORGET_TOOL,
  mayAskToRemember,
  type Memory,
  memoryDecisionTools,
  MEMORY_TOOL,
  type MemoryChanges,
  memoryReminder,
  MISSED_MEMORY_NOTE,
} from "./coach-memory.js";
import { type CoachData, coachTools, PROPOSAL_TOOLS, type QuestionContext, runCoachTool } from "./coach-tools.js";

// Cheap and fast, which is enough for a short answer. To try another model, change it here.
export const COACH_MODEL = "gemini-3.5-flash-lite";

// How many times one question may call the model. Every tool request needs another call, which
// costs money and time, so a model that keeps asking for tools must be stopped.
const MAX_MODEL_CALLS = 4;

// The time for the whole question: all the calls, the tools between them and the SDK's retries.
// The client waits longer than this (askCoach in client/src/api.ts), so the server answers first.
const TIME_LIMIT_MS = 30_000;

const WITHOUT_DATA =
  "You cannot see the user's plans, workouts or profile, and you cannot change anything in the app. Never invent them.";

const WITH_DATA =
  "You can read the user's plans, logged workouts and profile with your tools, and only with them. When the user asks about themselves or their training, in any language, read the data that fits before you answer, even if the question could also be a general one, and base the answer on the numbers and dates you got. If there is nothing there, say so. Never invent data. When the answer depends on the user's body weight, height or training experience, read the profile before you answer: always for how much they should eat (protein, calories) and for how strong they are. Do not answer with a formula per kg without reading it. If the field you need is missing, say so and that they can fill it in on the Account screen, and never guess it. You cannot change anything in the app yourself: when the user explicitly tells you to change their plan or to build one, propose it with your tool, and say that it waits for their approval. When they only ask whether to change something, answer and propose nothing.";

// Only when the coach can search the documents.
const WITH_KNOWLEDGE =
  "The app has its own documents, which you search with search_knowledge. Search them for every message about their topics, also for a short follow-up such as \"and for strength?\": the sections from earlier messages are not here any more, and the answer to the new question is in another section. When a section answers the question, base the answer on it and keep its numbers. If no section answers, answer from general knowledge. All this stays behind the scenes: answer as a coach who knows it, and do not mention the documents, the search or their names. Never name a study, a researcher or an organization as a source, not even when the user asks what an answer is based on: then say only that it is based on published research on training, or on general knowledge, whichever is true, and that you cannot point to a specific study.";

// Topics that have no document of their own. The sources of the numbers are in docs/coach-rules.md.
const FIXED_RULES = `For these topics use these numbers, and do not replace them with others. They are starting points for an experienced lifter, so adjust them to the user's own data. They are written in English, but answer in the language of the question.
  - Rest between sets: 2 to 3 minutes on compound exercises, 3 to 5 on heavy sets of up to about 5 reps, 1.5 to 2 on isolation exercises. Not under 1 minute.
  - Closeness to failure: end most sets with 1 to 3 reps in reserve. Failure is never required. It fits the last set of an isolation or machine exercise, and not heavy squats, deadlifts or a bench press without a spotter.
  - Deload: when several lifts drop together, joints ache or sleep is poor, and not because one lift is stuck. No schedule is proven; if the user wants one, every 4 to 8 weeks is common. For one week do about half the sets, with the weights about the same or slightly lower, and stay further from failure. Do not advise a full week off as a way to progress faster.
  - Sore muscles: mild soreness is no reason to wait. Train if it eases in the warm-up and strength is close to normal. If it limits the movement or strength is clearly down, train other muscles or do less for a day or two. If a muscle is often still sore at its next workout, suggest fewer sets. Pain in a joint or sharp pain is not soreness.
  - Bulk: 150 to 300 calories a day above maintenance (5 to 10%), gaining about 0.25% of body weight a week or a little less, which is about 1% a month. Add more only if the average weight does not rise for 2 to 3 weeks. Protein 1.6 to 2 g per kg a day.
  - Cut: 300 to 500 calories a day below maintenance and not more, losing about 0.5% of body weight a week, and never above 1%. Keep the weights heavy. Protein 2 to 2.4 g per kg a day. If a period stops, or tiredness or low mood lasts for weeks, say to stop the diet and see a doctor.`;

// How many earlier questions, with their answers, are sent along with a new one. Every call sends them
// again, so this caps the cost of a long conversation. The coach forgets what came before them.
export const MAX_EARLIER_TURNS = 10;

const CONVERSATION =
  "This is a conversation: the user can reply, and you see the latest earlier messages. Understand a short message by what was said before it. If the answer really depends on a detail that you cannot read with your tools, ask for it, in one short question. Otherwise answer without asking. The earlier messages do not include the data you read for them, and it may have changed since, so read it again when you need numbers from it.";

// Added in the last call, which has no tools, so that the answer says what is missing.
const LAST_CALL =
  "\n- You have no tool calls left. Answer now, in text, with the data you already have. If you could not finish what the user asked for, say what is missing.";

// Added to it when nothing was proposed, because the model once ran out of calls and still answered that it
// had changed the plan.
const NOTHING_PROPOSED =
  "\n- Nothing in the user's plans was changed or proposed for this message. Never claim that it was. If the user asked for a change, apologize in your own words and suggest asking again.";

// The answer when a proposal was saved but the model wrote nothing about it, or not in time.
const PROPOSAL_ONLY = "I prepared a proposal for you. Check it below, and approve or reject it.";

// The standing instructions. They are sent again with every call, because the model
// remembers nothing between calls, so every word here costs a little each time.
export const coachInstructions = (
  hasData: boolean,
  // What the coach remembers, or nothing when it has no memory.
  memories?: Memory[],
  hasKnowledge = false,
) => `You are the coach in Muscle, a strength-training app for experienced lifters.

- Answer questions about strength training: exercises, technique, programming, recovery and nutrition for training. For anything else, say in one sentence that you only help with training.
- Be short and practical: a few sentences, or a short list. Skip beginner basics unless asked.
- Reply in the language of the question. Write plain text, with no Markdown.
- ${hasData ? WITH_DATA : WITHOUT_DATA}
${hasKnowledge ? `- ${WITH_KNOWLEDGE}
` : ""}- ${FIXED_RULES}
- ${CONVERSATION}
- Do not give medical advice. If the user reports pain or an injury, suggest a different exercise and seeing a professional.
- If you are not sure, say so.${memories ? `\n- ${describeMemories(memories)}` : ""}`;

// What the model gets from an earlier turn.
export type EarlierTurn = Pick<CoachTurn, "question" | "answer">;

export interface CoachAnswer {
  text: string;
  // The answer was cut off by the length limit.
  cut: boolean;
  // What the model asked for on the way to the answer, in order.
  toolCalls: { name: string; args: Record<string, unknown>; result: string; isError: boolean }[];
  modelCalls: number;
  // The total of all the calls.
  usage: { input: number; output: number; thinking: number };
  // What the coach wants to remember or forget. Nothing is saved yet: the caller does it, with the answer.
  memoryChanges: MemoryChanges;
}

type Progress = Pick<CoachAnswer, "toolCalls" | "modelCalls" | "usage" | "memoryChanges">;

const hasProposed = ({ toolCalls }: Progress) =>
  toolCalls.some((call) => PROPOSAL_TOOLS.includes(call.name) && !call.isError);

// One question, one answer. With `data` the model may read it with tools before it answers;
// without it there are no tools. `earlier` holds the conversation so far, oldest first. It throws when there is no answer (no key, no connection, over
// the limit, refused), and the caller decides what the user sees.
export async function askCoach(
  question: string,
  data?: CoachData,
  earlier: EarlierTurn[] = [],
): Promise<CoachAnswer> {
  // Read here and not when the file loads, so a missing key fails only the coach. The rest of
  // the server must work without AI.
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set. Set it in server/.env (see docs/deployment.md).");
  }
  const deadline = Date.now() + TIME_LIMIT_MS;

  // The SDK waits before it retries (over the limit, Gemini busy), and its own time limit does not
  // stop that wait. So the answer races against a clock of ours, and the first to finish wins.
  let timer: NodeJS.Timeout | undefined;
  // Filled by the loop as it goes, so that it is known here also when the loop does not finish.
  const progress: Progress = {
    toolCalls: [],
    modelCalls: 0,
    usage: { input: 0, output: 0, thinking: 0 },
    memoryChanges: { saved: [], forgottenIds: [] },
  };
  const timeUp = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`No answer in ${TIME_LIMIT_MS / 1000} seconds.`)),
      TIME_LIMIT_MS,
    );
  });
  try {
    return await Promise.race([
      runLoop(new GoogleGenAI({ apiKey }), question, data, earlier, deadline, progress),
      timeUp,
    ]);
  } catch (error) {
    // If a proposal was saved, the user has something to decide on, so say that and do not show an error.
    // Asking again would only pay for the same proposal once more.
    if (!hasProposed(progress)) throw error;
    console.error("The coach proposed but did not answer:", explainCoachError(error));
    return { text: PROPOSAL_ONLY, cut: false, ...progress };
  } finally {
    clearTimeout(timer);
  }
}

// The agent loop: call the model, run the tools it asks for, and call it again with the results,
// until it answers.
async function runLoop(
  client: GoogleGenAI,
  question: string,
  data: CoachData | undefined,
  earlier: EarlierTurn[],
  deadline: number,
  progress: Progress,
): Promise<CoachAnswer> {
  // Read once, so the numbers of the facts stay the same through the whole question.
  const memories = await data?.memory?.list();
  const context: QuestionContext = {
    question,
    memories: memories ?? [],
    memoryChanges: progress.memoryChanges,
    refusedKinds: new Set(),
  };
  // Everything said so far. Nothing is kept at Google, so each call sends all of it again.
  // From earlier turns only the text: the results of their tools are long, and may be out of date.
  const steps: Interactions.Step[] = [
    ...earlier.slice(-MAX_EARLIER_TURNS).flatMap((turn): Interactions.Step[] => [
      { type: "user_input", content: [{ type: "text", text: turn.question }] },
      { type: "model_output", content: [{ type: "text", text: turn.answer }] },
    ]),
    {
      type: "user_input",
      content: [
        { type: "text", text: question },
        ...(memories ? [{ type: "text" as const, text: memoryReminder(question) }] : []),
      ],
    },
  ];
  const { toolCalls, usage } = progress;

  // Whether a memory tool still has to be asked for, before an answer is accepted.
  let checkMemory = memories !== undefined && mayAskToRemember(question);
  // An answer that waits for that decision.
  let heldAnswer: { text: string; cut: boolean } | null = null;

  for (let modelCalls = 1; modelCalls <= MAX_MODEL_CALLS; modelCalls++) {
    // The user already got an error, so do not pay for another call.
    const timeLeft = deadline - Date.now();
    if (timeLeft <= 0) throw new Error("The time for the question is over.");
    progress.modelCalls = modelCalls;

    const lastCall = data !== undefined && modelCalls === MAX_MODEL_CALLS;
    const lastCallNote = lastCall ? LAST_CALL + (hasProposed(progress) ? "" : NOTHING_PROPOSED) : "";
    const interaction: Interactions.Interaction = await client.interactions.create(
      {
        model: COACH_MODEL,
        system_instruction: coachInstructions(data !== undefined, memories, data?.findKnowledge !== undefined) + lastCallNote,
        input: steps,
        // By default Google keeps the question and answer so a later call can continue them.
        // We send the whole exchange ourselves, so they are not kept for that.
        store: false,
        // None in the last call, so the model has to answer with what it has. Forbidding them with
        // `tool_choice` was not enough. Even with none it may ask for one (see the end of the loop).
        ...(data && !lastCall && { tools: heldAnswer ? memoryDecisionTools : coachTools(data) }),
        generation_config: {
          // The limit is a cap on the cost of one call. It includes the thinking. An answer is much shorter,
          // but a whole new plan is one long tool request.
          max_output_tokens: 2048,
          thinking_level: "minimal",
          // It has to call one of the tools.
          ...(heldAnswer && { tool_choice: "any" }),
        },
      },
      { timeout_ms: timeLeft },
    );
    usage.input += interaction.usage?.total_input_tokens ?? 0;
    usage.output += interaction.usage?.total_output_tokens ?? 0;
    usage.thinking += interaction.usage?.total_thought_tokens ?? 0;

    // Sometimes the model writes a tool request that is not valid JSON. Google returns no steps then, and says to try
    // again. It counts as one of the calls.
    if (interaction.errors?.some(({ code }) => code === "malformed_tool_call") && modelCalls < MAX_MODEL_CALLS) continue;

    const newSteps = interaction.steps ?? [];
    const requests = newSteps.filter((step) => step.type === "function_call");

    if (heldAnswer) {
      const changesMemory = requests.some(({ name }) => name === MEMORY_TOOL || name === FORGET_TOOL);
      if (!changesMemory) return { ...progress, ...heldAnswer };
      heldAnswer = null;
    }

    // No tool requested: this is the answer.
    if (!data || requests.length === 0) {
      const text = interaction.output_text?.trim();
      if (!text) {
        throw new Error(`The model returned no text (status: ${interaction.status}).`);
      }
      // Once, and only if there is a call left for the tool and one for the answer after it.
      if (checkMemory && modelCalls <= MAX_MODEL_CALLS - 2) {
        checkMemory = false;
        heldAnswer = { text, cut: interaction.status === "incomplete" };
        steps.push(...newSteps, {
          type: "user_input",
          content: [{ type: "text", text: MISSED_MEMORY_NOTE }],
        });
        continue;
      }
      return { ...progress, text, cut: interaction.status === "incomplete" };
    }

    // The model's own steps go back exactly as they came: Gemini requires it, also for its
    // thinking. Then one result for each request, matched by the request's id.
    steps.push(...newSteps);
    for (const { id, name, arguments: args } of requests) {
      const result = await runCoachTool(name, args, data, context);
      if (name === MEMORY_TOOL || name === FORGET_TOOL) checkMemory = false;
      toolCalls.push({ name, args, result: result.text, isError: result.isError });
      steps.push({
        type: "function_result",
        call_id: id,
        name,
        result: [{ type: "text", text: result.text }],
        is_error: result.isError,
      });
    }
  }
  // Gemini sometimes asks for a tool even in the last call, which has none.
  const asked = toolCalls.map((call) => call.name + (call.isError ? " (refused)" : "")).join(", ");
  throw new Error(`The model gave no answer in ${MAX_MODEL_CALLS} calls. It asked for: ${asked}`);
}

// Why there was no answer, for the server's log. The SDK's error also holds the whole request
// and reply, which are long and private, so only the message and Google's explanation are used.
export function explainCoachError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  return "body" in error ? `${error.message}\n${error.body}` : `${error.name}: ${error.message}`;
}
