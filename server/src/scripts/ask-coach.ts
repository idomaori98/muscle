// Asks the coach a question, or holds a conversation, from the terminal and shows everything about the call: what was
// sent, which tools the model asked for, what came back, how many tokens and what they cost. For
// trying out the instructions and the tools. The user is made up (made-up-user.ts). Only the knowledge documents are read from
// the real database, and they hold nothing about users.
// Usage: npm run coach:ask -w @training/server -- "your question"
// With --chat and no question, it is a conversation: write a message, read the answer and reply.
// With --empty-profile, the user did not fill in the profile.
import { createInterface } from "node:readline/promises";
import {
  askCoach,
  COACH_MODEL,
  coachInstructions,
  type EarlierTurn,
  explainCoachError,
} from "../coach.js";
import { db } from "../db.js";
import { findKnowledge } from "../knowledge-store.js";
import { madeUpMemory, madeUpUser } from "./made-up-user.js";

// Dollars per million tokens on the paid tier, checked on 2026-12-26. The free tier costs
// nothing. Thinking is billed as output. Update these together with COACH_MODEL.
const PRICE = { input: 0.3, output: 2.5 };

const FLAGS = ["--chat", "--empty-profile"];
const words = process.argv.slice(2);
const isChat = words.includes("--chat");
const emptyProfile = words.includes("--empty-profile");
const memory = madeUpMemory();
const data = madeUpUser({ emptyProfile, memory, findKnowledge });

// Asks one question and prints everything about it. Returns the answer, or null if there was none.
async function ask(question: string, earlier?: EarlierTurn[]): Promise<string | null> {
  const start = performance.now();
  try {
    const { text, cut, toolCalls, modelCalls, usage, memoryChanges } = await askCoach(question, data, earlier);
    memory.apply(memoryChanges);
    const seconds = ((performance.now() - start) / 1000).toFixed(1);
    const cost =
      (usage.input * PRICE.input + (usage.output + usage.thinking) * PRICE.output) / 1_000_000;

    for (const { name, args, result } of toolCalls) {
      console.log(`--- Tool\n${name}(${JSON.stringify(args)})\n-> ${result}\n`);
    }
    console.log(`--- Answer${cut ? " (cut off by the length limit)" : ""}\n${text}\n`);
    console.log("--- Cost");
    console.log(`Calls to the model: ${modelCalls}`);
    console.log(`Tokens: ${usage.input} in, ${usage.output} out, ${usage.thinking} thinking`);
    console.log(`Paid tier: $${cost.toFixed(6)}, or $${(cost * 1000).toFixed(2)} for 1,000 like it`);
    console.log(`Time: ${seconds} s`);
    return text;
  } catch (error) {
    console.error(`--- No answer\n${explainCoachError(error)}`);
    process.exitCode = 1;
    return null;
  }
}

// A conversation: every line is a message, until an empty line or Ctrl+D. It is kept only in memory.
async function chat() {
  const earlier: EarlierTurn[] = [];
  const lines = createInterface({ input: process.stdin, output: process.stdout, prompt: "\nYou: " });
  lines.prompt();
  for await (const line of lines) {
    const question = line.trim();
    if (!question) break;
    console.log(`\n--- Question ${earlier.length + 1}\n${question}\n`);
    const answer = await ask(question, earlier);
    // A question with no answer is not part of the conversation, and can be asked again.
    if (answer !== null) earlier.push({ question, answer });
    lines.prompt();
  }
  lines.close();
}

const question = words.filter((word) => !FLAGS.includes(word)).join(" ").trim();

if (!question && !isChat) {
  console.error('Write a question: npm run coach:ask -w @training/server -- "your question"');
  process.exitCode = 1;
} else {
  console.log(`--- Model\n${COACH_MODEL}\n`);
  console.log(`--- Instructions\n${coachInstructions(true, await memory.list(), true)}\n`);
  if (isChat) {
    await chat();
  } else {
    console.log(`--- Question\n${question}\n`);
    await ask(question);
  }
}

// Otherwise the script would never exit.
await db.$client.end();
