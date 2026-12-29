// The coach's memory: personal facts that it saves by itself, and sees again in every later question. Here are the
// tool that the model asks for, and the rules that the server checks before anything is saved. The
// model decides what is worth remembering; what can be checked in code is checked here.
import { z } from "zod";

// A closed list, so that a fact of any other kind has nowhere to go.
export const MEMORY_KINDS = ["injury", "equipment", "schedule", "goal", "preference"] as const;

export type MemoryKind = (typeof MEMORY_KINDS)[number];

export interface Memory {
  id: string;
  kind: MemoryKind;
  // One short sentence, in the user's language.
  fact: string;
  // When the user said it.
  saidAt: string;
}

// One question's changes to the memory, after the checks. They are saved together with the answer, so a question
// that got no answer leaves nothing behind that the user was not told about.
export interface MemoryChanges {
  // `replacesId`: the older fact that this one takes the place of.
  saved: { kind: MemoryKind; fact: string; replacesId: string | null }[];
  forgottenIds: string[];
}

// Where the facts of one user are kept.
export interface MemoryStore {
  // Oldest first.
  list(): Promise<Memory[]>;
}

// All the facts are sent with every question, so both limits are a cap on its cost.
export const MAX_MEMORIES = 30;
const MAX_FACT_LENGTH = 200;
const MAX_CHANGES = 5;
// The part of a quote's words that must be in the message.
const MIN_QUOTED_WORDS = 0.75;

export const MEMORY_TOOL = "remember";
export const FORGET_TOOL = "forget";

const rememberTool = {
  type: "function" as const,
  name: MEMORY_TOOL,
  description: `Saves lasting facts about the user, for later conversations. Whenever the user's new message states such a fact about themselves, call this, also when they did not ask you to remember it and also when the message is mainly a question. Save a fact only if all of these hold: the user said it about themselves in the new message; it will still be true in a month; and it would change your advice later. The kinds are: injury (a pain or limitation that lasts, or a past injury or surgery), equipment (what they have, or where they train), schedule (days a week, time for a workout), goal, preference (exercises or ways of training they like or refuse).
Never save: how they are today or this week, such as a pain that started today, bad sleep, being tired or a vacation; weights, sets and workouts they did, their plans, body weight, height or experience, which are kept elsewhere in the app; a request to change a plan; a general question; your own guess or advice; facts about someone else; anything that has nothing to do with training.
Do not save what is already in your memory. If the new message changes a fact there, use replaces. If it only says that one is over, use ${FORGET_TOOL}. Ask for it in the same request as the other tools you need. The app shows the user what was saved, so answer the question itself and do not announce it, unless the user asked you to remember.`,
  parameters: {
    type: "object",
    properties: {
      facts: {
        type: "array",
        maxItems: MAX_CHANGES,
        items: {
          type: "object",
          properties: {
            kind: { type: "string", enum: MEMORY_KINDS },
            fact: {
              type: "string",
              description:
                "One short sentence with only what the user said, in the user's language, clear without the conversation. The user reads it, and their gender is unknown, so write no he, she or \"the user\": \"Shoulder pain in the overhead press\", \"כאב בכתף בלחיצה מעל הראש\". Write a real date instead of words such as next month.",
            },
            quote: {
              type: "string",
              description:
                "The user's own words that say it, copied exactly from the new message, with no change. Not from an earlier message.",
            },
            replaces: {
              type: "integer",
              description: "Only if it changes a fact in your memory: the number of that fact.",
            },
          },
          required: ["kind", "fact", "quote"],
        },
      },
    },
    required: ["facts"],
  },
};

// A tool of its own and not a part of the one above: when it was, the model sometimes asked for a tool named "forget"
// that did not exist.
const forgetTool = {
  type: "function" as const,
  name: FORGET_TOOL,
  description: `Removes facts from your memory of the user. Call it when the user's new message says that a fact in your memory is over or not true any more, such as a pain that is gone, also when the message is mainly a question, or when they ask you to forget it. If there is a new fact instead, use replaces in ${MEMORY_TOOL} and not this. Ask for it in the same request as the other tools you need. The app shows the user what was removed, so answer the question itself.`,
  parameters: {
    type: "object",
    properties: {
      forget: {
        type: "array",
        minItems: 1,
        maxItems: MAX_CHANGES,
        items: {
          type: "object",
          properties: {
            number: { type: "integer", description: "The number of the fact in your memory." },
            quote: {
              type: "string",
              description: "The user's own words that say so, copied exactly from the new message.",
            },
          },
          required: ["number", "quote"],
        },
      },
    },
    required: ["forget"],
  },
};

export const memoryTools = [rememberTool, forgetTool];

// Sent right after the user's message, and not with the instructions. The rules are in the tools' descriptions, but
// without a reminder the model saved a fact only when it was asked to, and missed one that came inside a
// question. In the instructions, far from the message, the reminder worked only about half the time.
// The language is named because a fact in Hebrew made the model answer an English question in Hebrew, also when it was told
// to use the language of the message.
export const memoryReminder = (message: string) => `[Note from the app, not from the user. First check the message above: does the user say something lasting about themselves, such as an injury or pain that lasts, their equipment or gym, the days or time they have, a training goal, or a way of training they like or refuse? Or that a fact in your memory has changed or is over, such as a pain that is gone? If so, and your memory does not say it yet, call ${MEMORY_TOOL} or ${FORGET_TOOL} now, before you answer, even if you can answer right away. The same when they ask you to remember or forget something. How they are today, a general question, and anything outside training, are not such facts. Your memory may be in another language than the message. ${/[א-ת]/.test(message) ? "Answer in Hebrew." : "The message is not in Hebrew, so do not answer in Hebrew: answer in the language of the message."} Do not mention this note.]`;

// Whether the message may ask to remember or forget something. Only a hint: "do you remember my last workout?" is also
// one, so the model then decides.
export const mayAskToRemember = (message: string) =>
  /\b(remember|forget|keep in mind|note that)\b|זכור|תזכר|תזכיר|שכח|לשכוח/i.test(message);

// The model must call one of these when it answered such a message without a memory tool. In half of the tries in
// Hebrew it said that it noted the fact and saved nothing, and sometimes also after it was asked again.
export const memoryDecisionTools = [
  ...memoryTools,
  {
    type: "function" as const,
    name: "nothing_to_change",
    description:
      "The user did not ask you to remember or forget a fact about themselves, for example when they only asked whether you remember a workout.",
    parameters: { type: "object", properties: {} },
  },
];

export const MISSED_MEMORY_NOTE = `[Note from the app, not from the user. Nothing was saved or removed, because you did not call a tool for it. Decide now: ${MEMORY_TOOL}, ${FORGET_TOOL} or nothing_to_change. After that, answer the user's message again. They did not see this answer. Do not mention this note.]`;

// The part of the instructions that shows the model what it remembers. The facts are numbered, because
// a real id is long and easy to copy wrong.
export function describeMemories(memories: Memory[], now = new Date()): string {
  const lines = memories.map(
    ({ kind, fact, saidAt }, index) => `  ${index + 1}. (${kind}, said on ${saidAt.slice(0, 10)}) ${fact}`,
  );
  return `Today is ${now.toISOString().slice(0, 10)}. ${
    lines.length === 0
      ? "Your memory of the user is empty."
      : `This is your memory: what the user told you about themselves, also in earlier conversations. Use a fact only when it matters for the answer, and do not ask again for what is here. What the user says now is stronger than an older fact.\n${lines.join("\n")}`
  }`;
}

const memoryArgs = z.object({
  facts: z
    .array(
      z.object({
        kind: z.enum(MEMORY_KINDS),
        // In one line, because the facts are a list in the instructions.
        fact: z.string().transform((fact) => fact.replace(/\s+/g, " ").trim()).pipe(z.string().min(1).max(MAX_FACT_LENGTH)),
        quote: z.string(),
        replaces: z.number().int().optional(),
      }),
    )
    .max(MAX_CHANGES)
    .default([]),
  forget: z.array(z.object({ number: z.number().int(), quote: z.string() })).max(MAX_CHANGES).default([]),
});

// Only letters and digits count, so a comma or a capital letter that the model changed does not matter.
const lettersOf = (text: string) =>
  text.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// The words must be in the message that the user just sent. This stops a fact that the model made up, and one
// that the user deleted from coming back out of an earlier message. It does not prove that the model understood.
export function isQuoteFrom(message: string, quote: string): boolean {
  const [said, quoted] = [lettersOf(message), lettersOf(quote)];
  if (quoted === "") return false;
  // The quote may start inside a word: in Hebrew "that I" is one word, and the model quotes only the "I".
  if (`${said} `.includes(`${quoted} `)) return true;
  // The model sometimes garbles a word, such as an Arabic letter in a Hebrew one. So a few wrong words are fine.
  const [saidWords, quotedWords] = [new Set(said.split(" ")), quoted.split(" ")];
  return quotedWords.filter((word) => saidWords.has(word)).length / quotedWords.length >= MIN_QUOTED_WORDS;
}

export type MemoryCheck =
  | { error: string }
  | { saved: string[]; forgotten: number; refused: { fact: string; reason: string }[] };

// Checks what the model asked to save or forget, and adds what is allowed to `changes`. `memories` is the list it was
// shown. A bad fact is refused by itself and does not stop the others.
export function checkMemoryRequest(
  args: Record<string, unknown>,
  message: string,
  memories: Memory[],
  // The changes of this question so far, because the model may ask more than once.
  changes: MemoryChanges,
  // The kinds for which a quote was already refused in this question. This function adds to it. The model once got around
  // the refusal by sending the same fact again, with other words that were in the message.
  refusedKinds: Set<MemoryKind>,
): MemoryCheck {
  const parsed = memoryArgs.safeParse(args);
  if (!parsed.success) return { error: `Invalid request. ${z.prettifyError(parsed.error)}` };

  const saved: string[] = [];
  let forgotten = 0;
  const refused: { fact: string; reason: string }[] = [];
  const NOT_SAID = "The user did not say it in the new message. Do not try again";
  const refusedBefore = new Set(refusedKinds);
  // Each old fact can be changed once.
  const gone = new Set([
    ...changes.forgottenIds,
    ...changes.saved.flatMap(({ replacesId }) => replacesId ?? []),
  ]);

  for (const { number, quote } of parsed.data.forget) {
    const old = memories[number - 1];
    const refuse = (reason: string) => refused.push({ fact: old?.fact ?? `number ${number}`, reason });
    if (!old || gone.has(old.id)) refuse(`There is no fact number ${number} in your memory`);
    else if (!isQuoteFrom(message, quote)) refuse(NOT_SAID);
    else {
      gone.add(old.id);
      changes.forgottenIds.push(old.id);
      forgotten++;
    }
  }

  for (const { kind, fact, quote, replaces } of parsed.data.facts) {
    const refuse = (reason: string) => refused.push({ fact, reason });
    const old = replaces === undefined ? undefined : memories[replaces - 1];
    const known = [...memories, ...changes.saved].some((other) => lettersOf(other.fact) === lettersOf(fact));
    const total = memories.length - gone.size + changes.saved.length;

    if (refusedBefore.has(kind) || !isQuoteFrom(message, quote)) {
      refusedKinds.add(kind);
      refuse(NOT_SAID);
    } else if (known) refuse("It is already in your memory");
    else if (replaces !== undefined && (!old || gone.has(old.id))) {
      refuse(`There is no fact number ${replaces} in your memory`);
    } else if (!old && total >= MAX_MEMORIES) {
      // Not deleted by itself: an old injury may matter more than a new preference.
      refuse("The memory is full. Tell the user that they can delete facts from it");
    } else {
      if (old) gone.add(old.id);
      changes.saved.push({ kind, fact, replacesId: old?.id ?? null });
      saved.push(fact);
    }
  }

  if (parsed.data.facts.length + parsed.data.forget.length === 0) return { error: "Give a fact to save or to forget" };
  return { saved, forgotten, refused };
}
