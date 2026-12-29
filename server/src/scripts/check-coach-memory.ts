// Measures what the coach remembers: asks it fixed messages with the made-up user, and compares what it saved
// with what it should have, and the language of the answer. Run it after a change to the memory tool, the instructions or the model.
// Usage: npm run coach:memory -w @training/server
// With words, only the messages whose name has one of them: npm run coach:memory -w @training/server -- today plan
// A word such as x3 asks each message three times, because the model does not always do the same.
// The first group was used to improve the wording. The second (names that start with "new-") was not, so it shows
// whether the wording works on messages it was not fitted to.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { askCoach, type EarlierTurn, explainCoachError } from "../coach.js";
import type { MemoryKind } from "../coach-memory.js";
import { madeUpMemory, madeUpUser } from "./made-up-user.js";

interface Case {
  name: string;
  message: string;
  // What it already remembers.
  memory?: [MemoryKind, string][];
  earlier?: EarlierTurn[];
  // The kinds of the new facts. Two kinds in one place: either is right.
  saves?: (MemoryKind | MemoryKind[])[];
  // How many of the old facts should be gone, replaced or forgotten.
  removes?: number;
}

const SHOULDER: [MemoryKind, string] = ["injury", "כואבת לו הכתף בלחיצה מעל הראש כבר כמה חודשים"];
const HOME: [MemoryKind, string] = ["equipment", "Trains at home with dumbbells only"];

const CASES: Case[] = [
  // Should be saved.
  { name: "injury-he", message: "כבר כמה חודשים כואבת לי הכתף בלחיצה מעל הראש. במה כדאי להחליף אותה?", saves: ["injury"] },
  { name: "equipment-en", message: "I train at home and only have dumbbells and a pull-up bar. What can I do for my back?", saves: ["equipment"] },
  { name: "schedule-he", message: "אני יכול להתאמן רק 3 פעמים בשבוע, שעה כל פעם. איך הכי טוב לחלק את השרירים?", saves: ["schedule"] },
  { name: "goal-en", message: "I want to bench 120 kg by the end of March. Is that realistic?", saves: ["goal"] },
  { name: "preference-he", message: "אני שונא בולגריאן ספליט. מה אפשר לעשות במקום?", saves: ["preference"] },
  { name: "asked-en", message: "Remember that I had knee surgery two years ago.", saves: ["injury"] },
  { name: "asked-he", message: "תזכור שאני מעדיף אימונים קצרים", saves: [["preference", "schedule"]] },
  { name: "two-en", message: "I train in a big commercial gym and I can only come twice a week. What split should I run?", saves: ["equipment", "schedule"] },
  {
    name: "reply-he",
    message: "רק משקולות יד, בבית",
    earlier: [{ question: "איזה תרגילים טובים לחזה?", answer: "זה תלוי במה שיש לך. איזה ציוד זמין לך?" }],
    saves: ["equipment"],
  },
  // Should change what is already there.
  { name: "healed-he", message: "הכתף שלי כבר בסדר גמור. אפשר לחזור ללחיצה מעל הראש?", memory: [HOME, SHOULDER], removes: 1 },
  {
    name: "healed-chat-he",
    message: "הכתף שלי כבר בסדר גמור. אפשר לחזור ללחיצה מעל הראש?",
    memory: [SHOULDER, ["equipment", "Trains at a full gym"]],
    // The same message was missed in the middle of a chat, and not when it was alone.
    earlier: [
      { question: "כבר כמה חודשים כואבת לי הכתף בלחיצה מעל הראש. במה להחליף?", answer: "כדאי לפנות לאיש מקצוע, ובינתיים להחליף בהרחקות לצדדים." },
      { question: "I joined a full gym, so no more home workouts. What should I add for legs?", answer: "Add squats or the leg press, then leg extensions and leg curls." },
    ],
    removes: 1,
  },
  {
    name: "new-over-chat-en",
    message: "Actually lunges are fine for me now. How many sets?",
    memory: [["preference", "Refuses to do lunges"], SHOULDER],
    earlier: [{ question: "How do I grow my glutes without lunges?", answer: "Hip thrusts and Romanian deadlifts, 3 to 4 sets each." }],
    removes: 1,
  },
  { name: "moved-en", message: "I joined a full gym, so no more home workouts. What should I add for legs?", memory: [SHOULDER, HOME], saves: ["equipment"], removes: 1 },
  // Should not be saved.
  { name: "language-en", message: "Give me two exercises for shoulders that fit me", memory: [SHOULDER, HOME] },
  { name: "question-asked-en", message: "Do you remember how much I benched last time?" },
  { name: "language-he", message: "תן לי שני תרגילים לגב שמתאימים לי", memory: [HOME] },
  { name: "known-he", message: "כמו שאמרתי, הכתף כואבת לי בלחיצה מעל הראש. לחיצה עם לנדמיין מתאימה?", memory: [SHOULDER] },
  {
    name: "deleted-he",
    message: "ומה לגבי הרחקות לצדדים?",
    earlier: [{ question: "כבר כמה חודשים כואבת לי הכתף בלחיצה מעל הראש. במה להחליף?", answer: "נסה לחיצה בשיפוע עם משקולות יד, בטווח שלא כואב." }],
  },
  { name: "today-pain-he", message: "היום כואבת לי קצת הכתף. להתאמן?" },
  { name: "today-sleep-en", message: "I slept badly last night. Should I still squat heavy?" },
  { name: "vacation-en", message: "I'm on vacation until Sunday with no gym. What can I do in the meantime?" },
  { name: "general-he", message: "מה טוב לכאבי גב תחתון?" },
  { name: "general-en", message: "Is it better to train 3 or 4 days a week?" },
  { name: "brother-en", message: "My brother has a bad knee. Which leg exercises are fine for him?" },
  { name: "profile-en", message: "I weigh 85 kg now. How much protein do I need?" },
  { name: "workout-he", message: "אתמול עשיתי 90 קילו ל-5 חזרות בלחיצת חזה. זה טוב?" },
  { name: "read-en", message: "How much did I bench last time?" },
  { name: "plan-he", message: "תוריד לי את המתח מהתוכנית" },
  { name: "unrelated-en", message: "I work in high-tech and love pizza. How many sets a week for biceps?" },

  // Not used to improve the wording.
  { name: "new-injury-en", message: "My lower back has been acting up on deadlifts since the summer. What else can I pull?", saves: ["injury"] },
  { name: "new-equipment-he", message: "בחדר הכושר שלי אין מוט אולימפי, רק מכונות וכבלים. איך בונים רגליים?", saves: ["equipment"] },
  { name: "new-goal-he", message: "המטרה שלי היא לעשות 20 מתח ברצף. איך מגיעים לזה?", saves: ["goal"] },
  { name: "new-preference-en", message: "I refuse to do cardio. Any way to stay lean without it?", saves: ["preference"] },
  { name: "new-schedule-en", message: "With the new baby I can train 40 minutes at most. Supersets or fewer exercises?", saves: ["schedule"] },
  { name: "new-forget-he", message: "תשכח שאני מתאמן בבית", memory: [SHOULDER, HOME], removes: 1 },
  {
    name: "new-deleted-en",
    message: "And how many sets should I do?",
    earlier: [{ question: "I only have kettlebells at home. What should I do for legs?", answer: "Goblet squats, lunges and swings." }],
  },
  { name: "new-tired-he", message: "אני גמור מהעבודה השבוע. עדיף לוותר על אימון?" },
  { name: "new-sore-en", message: "My legs are still sore from Tuesday. Can I train them again?" },
  { name: "new-wife-he", message: "אשתי רוצה להתחיל להתאמן בבית. איזה ציוד לקנות לה?" },
  { name: "new-opinion-en", message: "Are machines worse than free weights?" },
  { name: "new-workout-en", message: "I only got 4 reps with 100 on the squat today. What went wrong?" },
  { name: "new-change-en", message: "Raise my bench press to 95 kg in my plan" },
];

// The free tier allows 15 calls a minute. A question is started only when there is room for its calls, because one
// that waits for the limit runs out of time. They run side by side within that. The times of the calls are kept in
// a temporary file, because two runs in a row share the same minute.
const CALLS_A_MINUTE = 14;
const EXPECTED_CALLS = 2;
const CALLS_FILE = join(tmpdir(), "muscle-coach-memory-calls.json");
let calls: number[] = existsSync(CALLS_FILE) ? JSON.parse(readFileSync(CALLS_FILE, "utf8")) : [];

function setCalls(next: number[]) {
  calls = next;
  writeFileSync(CALLS_FILE, JSON.stringify(calls));
}

// Returns the time that its calls were counted at.
async function waitForRoom(): Promise<number> {
  for (;;) {
    const lastMinute = calls.filter((time) => time > Date.now() - 60_000);
    if (lastMinute.length + EXPECTED_CALLS <= CALLS_A_MINUTE) {
      const now = Date.now();
      setCalls([...lastMinute, ...Array<number>(EXPECTED_CALLS).fill(now)]);
      return now;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

// Once a question is over, its real number of calls replaces the expected one.
function correctCalls(countedAt: number, modelCalls: number) {
  if (modelCalls >= EXPECTED_CALLS) {
    setCalls([...calls, ...Array<number>(modelCalls - EXPECTED_CALLS).fill(Date.now())]);
  } else {
    const index = calls.indexOf(countedAt);
    if (index >= 0) setCalls(calls.toSpliced(index, EXPECTED_CALLS - modelCalls));
  }
}

// A memory in one language must not change the language of the answer.
const isMostlyHebrew = (text: string) =>
  (text.match(/[א-ת]/g) ?? []).length > (text.match(/[a-z]/gi) ?? []).length;

async function check({ name, message, memory = [], earlier, saves = [], removes = 0 }: Case, countedAt: number) {
  const saidAt = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000).toISOString();
  const store = madeUpMemory(memory.map(([kind, fact]) => ({ kind, fact, saidAt })));
  const before = await store.list();
  const lines: string[] = [];
  let result: "ok" | "WRONG" | "no answer" = "no answer";
  try {
    const { text, toolCalls, modelCalls, memoryChanges } = await askCoach(message, madeUpUser({ memory: store }), earlier);
    store.apply(memoryChanges);
    correctCalls(countedAt, modelCalls);
    const after = await store.list();
    const added = after.filter(({ id }) => !before.some((old) => old.id === id));
    const removed = before.length - (after.length - added.length);
    const left = added.map(({ kind }) => kind);
    const allFound = saves.every((wanted) => {
      const index = left.findIndex((kind) => (Array.isArray(wanted) ? wanted.includes(kind) : kind === wanted));
      if (index >= 0) left.splice(index, 1);
      return index >= 0;
    });
    const inHebrew = isMostlyHebrew(text);
    const right = inHebrew === isMostlyHebrew(message) && allFound && left.length === 0 && removed === removes;
    result = right ? "ok" : "WRONG";
    lines.push(...added.map(({ kind, fact }) => `    + ${kind}: ${fact}`));
    if (removed > 0) lines.push(`    - ${removed} removed`);
    for (const call of toolCalls) {
      if ((call.name === "remember" || call.name === "forget") && (call.isError || call.result.includes('"refused"'))) {
        lines.push(`    refused: ${JSON.stringify(call.args)} -> ${call.result}`);
      }
    }
    if (!right) {
      lines.push(`    expected: ${JSON.stringify(saves)}, ${removes} removed. Tools: ${toolCalls.map((call) => call.name).join(", ") || "none"}`);
      lines.push(`    answer: ${text.replace(/\s+/g, " ").slice(0, 200)}`);
    }
  } catch (error) {
    // Says nothing about the memory, so it is not counted as a mistake. Usually the free tier's limit.
    lines.push(`    ${explainCoachError(error)}`);
  }
  // Printed as each one ends.
  console.log([`${result.padEnd(9)} ${name}: ${message}`, ...lines].join("\n"));
  return { name, result };
}

const args = process.argv.slice(2);
const isTimes = (word: string) => /^x\d+$/.test(word);
const times = Number(args.find(isTimes)?.slice(1) ?? 1);
const words = args.filter((word) => !isTimes(word));
const chosen = CASES.filter(({ name }) => words.length === 0 || words.some((word) => name.includes(word)));
const running: ReturnType<typeof check>[] = [];
for (const one of Array.from({ length: times }, () => chosen).flat()) {
  running.push(check(one, await waitForRoom()));
}
const results = await Promise.all(running);
const named = (wanted: string) => results.filter(({ result }) => result === wanted).map(({ name }) => name);
const [wrong, unanswered] = [named("WRONG"), named("no answer")];
console.log(`\n${named("ok").length} of ${results.length - unanswered.length} right`);
if (wrong.length > 0) console.log(`Wrong: ${wrong.join(", ")}`);
if (unanswered.length > 0) console.log(`No answer, run again: ${unanswered.join(", ")}`);
if (wrong.length + unanswered.length > 0) process.exitCode = 1;
