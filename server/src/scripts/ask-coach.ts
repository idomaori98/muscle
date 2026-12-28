// Asks the coach a question, or holds a conversation, from the terminal and shows everything about the call: what was
// sent, which tools the model asked for, what came back, how many tokens and what they cost. For
// trying out the instructions and the tools. The plans and workouts are made up: Gemini's free tier may use
// what it is sent, and this way the answers can be compared between runs.
// Usage: npm run coach:ask -w @training/server -- "your question"
// With --chat and no question, it is a conversation: write a message, read the answer and reply.
// With --empty-profile, the user did not fill in the profile.
import { createInterface } from "node:readline/promises";
import type { ExerciseSession, Profile, ProposedPlan } from "@training/shared";
import {
  askCoach,
  COACH_MODEL,
  coachInstructions,
  type EarlierTurn,
  explainCoachError,
} from "../coach.js";
import type { CoachData } from "../coach-tools.js";
import type { NamedPlan } from "../plan-store.js";
import { exerciseSeeds } from "../seed/exercises.js";

// Dollars per million tokens on the paid tier, checked on 2026-12-26. The free tier costs
// nothing. Thinking is billed as output. Update these together with COACH_MODEL.
const PRICE = { input: 0.3, output: 2.5 };

// A workout this many days ago, with sets of [weight, reps].
function session(daysAgo: number, ...sets: [number, number][]): ExerciseSession {
  return {
    workoutId: `made-up-${daysAgo}`,
    finishedAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString(),
    sets: sets.map(([weight, reps]) => ({ weight, reps })),
  };
}

// A bench press that improved and then got stuck at 90 kg, pull-ups that improve, and nothing
// logged for any other exercise.
const HISTORY: Record<string, ExerciseSession[]> = {
  "barbell-bench-press": [
    session(42, [80, 8], [80, 8], [80, 7]),
    session(35, [82.5, 8], [82.5, 7], [82.5, 7]),
    session(28, [87.5, 6], [87.5, 6], [87.5, 5]),
    session(21, [90, 5], [90, 5], [90, 4]),
    session(14, [90, 5], [90, 4], [90, 4]),
    session(7, [90, 5], [90, 4], [90, 3]),
  ],
  "pull-up": [
    session(20, [0, 10], [0, 8], [0, 7]),
    session(10, [5, 8], [5, 7], [5, 6]),
    session(3, [10, 7], [10, 6], [10, 5]),
  ],
};

// One planned exercise: the same weight and reps in every set.
function planned(slug: string, sets: number, weight: number | null, reps: number) {
  const { name, equipment } = exerciseSeeds.find((seed) => seed.slug === slug)!;
  return { name, equipment, sets: Array.from({ length: sets }, () => ({ weight, reps })) };
}

// Two plans. The workouts above belong to "My plan", whose bench press target (92.5 kg) is above what
// was done, so an answer that mixes up the plan and the workouts is easy to see.
const PLANS: NamedPlan[] = [
  {
    id: "made-up-1",
    updatedAt: new Date(),
    name: "Full body idea",
    lastWorkoutAt: null,
    days: [{ name: "Full body", exercises: [planned("barbell-bench-press", 2, 70, 10)] }],
  },
  {
    id: "made-up-2",
    updatedAt: new Date(),
    name: "My plan",
    lastWorkoutAt: HISTORY["pull-up"]!.at(-1)!.finishedAt,
    days: [
      { name: "Push", exercises: [planned("barbell-bench-press", 3, 92.5, 5)] },
      { name: "Pull", exercises: [planned("pull-up", 3, null, 10)] },
    ],
  },
];

const FLAGS = ["--chat", "--empty-profile"];
const words = process.argv.slice(2);
const isChat = words.includes("--chat");
const emptyProfile = words.includes("--empty-profile");
const PROFILE: Profile = emptyProfile
  ? { bodyWeight: null, heightCm: null, experience: null }
  : { bodyWeight: 82, heightCm: 178, experience: "3_to_5_years" };

// The new plan that waits, kept only while the script runs, so that a conversation can correct it.
let waitingPlan: ProposedPlan | null = null;

const data: CoachData = {
  getProfile: async () => PROFILE,
  getPlans: async () => PLANS,
  // Nothing is saved. The request itself is printed with the tools.
  saveProposal: async () => ({ replacedEarlier: false }),
  newPlans: {
    save: async (plan) => {
      const replacedEarlier = waitingPlan !== null;
      waitingPlan = plan;
      return { replacedEarlier };
    },
    getWaiting: async () => waitingPlan,
  },
  getExerciseId: async (slug) => `made-up-${slug}`,
  getExerciseHistory: async (slug) => HISTORY[slug] ?? [],
  // The same history, as workouts with one exercise each.
  getRecentWorkouts: async (limit) =>
    Object.entries(HISTORY)
      .flatMap(([slug, sessions]) => {
        const { name, equipment } = exerciseSeeds.find((seed) => seed.slug === slug)!;
        return sessions.map(({ finishedAt, sets }) => ({
          planName: "My plan",
          dayName: slug === "pull-up" ? "Pull" : "Push",
          finishedAt,
          exercises: [{ name, equipment, sets }],
        }));
      })
      .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
      .slice(-limit),
};

// Asks one question and prints everything about it. Returns the answer, or null if there was none.
async function ask(question: string, earlier?: EarlierTurn[]): Promise<string | null> {
  const start = performance.now();
  try {
    const { text, cut, toolCalls, modelCalls, usage } = await askCoach(question, data, earlier);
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
  console.log(`--- Instructions\n${coachInstructions(true)}\n`);
  if (isChat) {
    await chat();
  } else {
    console.log(`--- Question\n${question}\n`);
    await ask(question);
  }
}
