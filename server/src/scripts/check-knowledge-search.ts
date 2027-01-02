// Measures the search in the knowledge documents: fixed questions, and the section that should be found for each one.
// It reads the table in DATABASE_URL and does not change it, and asks Gemini only for embeddings of new questions.
// Usage: npm run knowledge:check -w @training/server
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import { db } from "../db.js";
import { EMBEDDING_MODEL, asQuestion, embedQuestion } from "../embeddings.js";
import { readKnowledge } from "../knowledge-files.js";
import { type FoundSection, searchKnowledge } from "../knowledge-store.js";

// Written in other words than the headings, as a user would ask. When two sections answer a question, both are listed.
// An empty list means that no document answers it. `en` and `he` ask the same thing.
const QUESTIONS: { sections: string[]; en: string; he: string }[] = [
  { sections: ["What counts as training volume"], en: "Do my warm-up sets count?", he: "סטים של חימום נחשבים?" },
  { sections: ["How to count sets from compound exercises"], en: "Does bench press count for my triceps too?", he: "לחיצת חזה נחשבת גם ליד אחורית?" },
  { sections: ["How many weekly sets for muscle growth"], en: "How much should I do for chest each week to get bigger?", he: "כמה סטים לחזה בשבוע כדי לגדול?" },
  { sections: ["Is more than 20 weekly sets better"], en: "I do 28 sets a week for quads, is that overkill?", he: "אני עושה 28 סטים בשבוע לארבע ראשי, זה מוגזם?" },
  { sections: ["How many sets for strength"], en: "I only care about my squat max, how much work do I need?", he: "חשוב לי רק להעלות את המקסימום בסקוואט, כמה סטים צריך?" },
  { sections: ["How many sets in one workout"], en: "Can I do all 16 back sets on the same day?", he: "אפשר לעשות את כל 16 הסטים לגב באותו יום?" },
  { sections: ["How to split the volume over the week"], en: "Is it better to hit each muscle once or twice a week?", he: "עדיף לאמן כל שריר פעם או פעמיים בשבוע?" },
  { sections: ["The minimum when time is short"], en: "I only have 30 minutes twice a week, what is the least that still works?", he: "יש לי רק חצי שעה פעמיים בשבוע, מה המינימום שעוד עובד?" },
  { sections: ["Keeping muscle and strength in a busy period"], en: "I have exams for two months, how do I not lose what I built?", he: "יש לי חודשיים של מבחנים, איך לא מאבדים את מה שבניתי?" },
  { sections: ["When to add or remove sets"], en: "I'm still sore when the next workout comes, should I cut back?", he: "אני עדיין תפוס כשמגיע האימון הבא, להוריד סטים?" },
  { sections: ["Limits of this evidence"], en: "Were these volume studies done on women too?", he: "המחקרים על נפח נעשו גם על נשים?" },
  { sections: ["Which supplements are worth taking"], en: "I don't want to waste money, which supplements actually do something?", he: "לא רוצה לבזבז כסף, אילו תוספים באמת עוזרים?" },
  { sections: ["Creatine: what it does and how much to take"], en: "How much creatine should I take?", he: "כמה קריאטין לקחת?" },
  { sections: ["Creatine: kidneys, water weight and hair loss"], en: "Will creatine make me go bald or hurt my kidneys?", he: "קריאטין גורם להתקרחות או פוגע בכליות?" },
  { sections: ["Caffeine before a workout"], en: "Does a coffee before the gym make me lift more?", he: "קפה לפני אימון עוזר להרים יותר?" },
  { sections: ["Caffeine: daily limit, side effects and sleep"], en: "I train at 8 pm, will an espresso ruin my night?", he: "אני מתאמן בשמונה בערב, אספרסו יהרוס לי את הלילה?" },
  { sections: ["Protein powder"], en: "How much protein do I need per day?", he: "כמה חלבון צריך ביום?" },
  { sections: ["Beta-alanine"], en: "My skin tingles after beta-alanine, is that normal?", he: "יש לי עקצוצים בעור אחרי בטא אלנין, זה תקין?" },
  { sections: ["Citrulline"], en: "Is citrulline malate good for getting more reps?", he: "ציטרולין עוזר לעשות יותר חזרות?" },
  { sections: ["BCAA and essential amino acids (EAA)"], en: "Should I drink aminos during my workout?", he: "כדאי לשתות חומצות אמינו באימון?" },
  { sections: ["Pre-workout powders"], en: "What is really inside those pre-workout tubs?", he: "מה באמת יש באבקות של לפני אימון?" },
  { sections: ["HMB"], en: "Is HMB worth it for someone who has trained for years?", he: "שווה לקחת HMB אחרי שנים של אימונים?" },
  { sections: ["Testosterone boosters and tribulus"], en: "Do natural test boosters work?", he: "תוספים טבעיים להעלאת טסטוסטרון עובדים?" },
  { sections: ["Glutamine, CLA and arginine"], en: "Does glutamine build muscle?", he: "גלוטמין עוזר לבנות שריר?" },
  { sections: ["Magnesium and ZMA"], en: "Will magnesium help my cramps and my sleep?", he: "מגנזיום יעזור לי להתכווצויות ולשינה?" },
  { sections: ["Omega-3 (fish oil)"], en: "Should I take fish oil capsules?", he: "כדאי לקחת כמוסות של שמן דגים?" },
  { sections: ["Curcumin (turmeric)"], en: "Does turmeric help with sore muscles?", he: "כורכום עוזר לשרירים תפוסים?" },
  { sections: ["Vitamin D"], en: "I hardly see the sun, would vitamin D make me stronger?", he: "אני כמעט לא רואה שמש, ויטמין D יחזק אותי?" },
  { sections: ["Ashwagandha"], en: "Is ashwagandha safe?", he: "אשווגנדה זה בטוח?" },
  { sections: ["Collagen"], en: "Can collagen strengthen my tendons?", he: "קולגן יכול לחזק לי את הגידים?" },
  { sections: ["Tart cherry"], en: "Does cherry juice speed up recovery?", he: "מיץ דובדבנים מזרז התאוששות?" },
  { sections: ["How to choose a safe product"], en: "How do I know that a powder is not contaminated?", he: "איך יודעים שאבקה לא מזוהמת בחומרים אסורים?" },
  { sections: ["How far to trust supplement research"], en: "Aren't these supplement studies paid for by the companies?", he: "המחקרים על תוספים לא ממומנים על ידי החברות?" },
  { sections: ["Who should ask a doctor before taking supplements"], en: "I take blood pressure pills, can I use supplements?", he: "אני לוקח כדורים ללחץ דם, מותר לי לקחת תוספים?" },
  { sections: ["Wrist pain in presses, curls and the front squat"], en: "My wrists hurt when I curl a straight bar, is the bent bar better?", he: "כואבים לי שורשי כף היד בכפיפה עם מוט ישר, מוט W עדיף?" },
  { sections: ["Knee pain in the squat, lunges and the leg extension"], en: "My knees hurt when I straighten my legs on the machine, what can I change?", he: "כואבות לי הברכיים בפשיטת ברכיים במכונה, מה לשנות?" },
  { sections: ["Adding weight or adding reps"], en: "Is it better to go up in weight or in reps?", he: "עדיף להעלות משקל או להעלות חזרות?" },
  { sections: ["When to raise the weight, and by how much"], en: "I hit all my reps today, how much should I add next time?", he: "הגעתי לכל החזרות היום, כמה להוסיף בפעם הבאה?" },
  { sections: ["Choosing the weight by percentages or by reps in reserve"], en: "Should I train with RPE or with percentages of my max?", he: "עדיף להתאמן לפי RPE או לפי אחוזים מהמקסימום?" },
  { sections: ["How fast to expect progress after years of training"], en: "I have trained for six years, how much can my squat still go up in a year?", he: "אני מתאמן שש שנים, בכמה הסקוואט עוד יכול לעלות בשנה?" },
  { sections: ["Is it a real plateau or just a bad day"], en: "I was weaker today than last week, should I worry?", he: "הייתי חלש היום יותר מאשר בשבוע שעבר, זה מדאיג?" },
  { sections: ["What to check first when a lift is stuck"], en: "My bench has been stuck at the same weight for two months, what now?", he: "אני תקוע על אותו משקל בלחיצת חזה כבר חודשיים, מה עכשיו?" },
  { sections: ["Does adding sets break a plateau"], en: "I stopped progressing, will more sets help?", he: "הפסקתי להתקדם, עוד סטים יעזרו?" },
  { sections: ["A stuck one-rep max: heavy weights and changing the reps"], en: "Do I need periodization to raise my max?", he: "צריך פריודיזציה כדי להעלות את המקסימום?" },
  { sections: ["Should you change exercises when progress stops"], en: "How often should I swap exercises to keep making progress?", he: "כל כמה זמן להחליף תרגילים כדי להמשיך להתקדם?" },
  { sections: ["Does a week off or a lighter week break a plateau"], en: "Will a deload week get me past a plateau?", he: "שבוע דילואד יעזור לי לצאת מתקיעות?" },
  { sections: ["Progress while losing weight"], en: "Can I still get stronger while I am cutting?", he: "אפשר להמשיך להתחזק בזמן חיטוב?" },
  { sections: ["Coming back after a break"], en: "I did not train for a month, what weights do I start with?", he: "לא התאמנתי חודש, עם איזה משקלים לחזור?" },
  { sections: ["Limits of the evidence on progression"], en: "Did anyone study lifters who were really stuck?", he: "יש מחקרים על מתאמנים שבאמת תקועים?" },
  { sections: ["What to do when an exercise hurts"], en: "Something aches during a set, do I push through or stop?", he: "משהו כואב לי באמצע סט, להמשיך או לעצור?" },
  { sections: ["Shoulder pain in the bench press, in dips and in other chest presses"], en: "My shoulder hurts when I bench, what can I do instead?", he: "הכתף כואבת לי בלחיצת חזה, מה לעשות במקום?" },
  { sections: ["Shoulder pain in overhead presses, lateral raises and pull-ups"], en: "I get a pinch in my shoulder when I press overhead, what should I change?", he: "יש לי צביטה בכתף בלחיצה מעל הראש, מה לשנות?" },
  { sections: ["Elbow pain in curls, triceps exercises and pull-ups"], en: "My elbows ache after arm day, which exercises are easier on them?", he: "המרפקים כואבים לי אחרי אימון ידיים, אילו תרגילים קלים להם יותר?" },
  { sections: ["Wrist pain in presses, curls and the front squat"], en: "My wrists hurt when I press a heavy bar, any fix?", he: "שורש כף היד כואב לי בלחיצות כבדות, מה עושים?" },
  { sections: ["Lower back pain in the deadlift, the squat and rows"], en: "My lower back hurts after deadlifts, what should I do for legs and back?", he: "הגב התחתון כואב לי אחרי דדליפט, מה לעשות במקום?" },
  { sections: ["Knee pain in the squat, lunges and the leg extension"], en: "My knees hurt when I squat, what can replace it?", he: "הברכיים כואבות לי בסקוואט, במה להחליף?" },
  { sections: ["How to come back to an exercise that hurt"], en: "My shoulder feels fine again, how do I start benching again?", he: "הכתף כבר לא כואבת, איך לחזור ללחיצת חזה?" },
  { sections: ["When pain in training needs a doctor"], en: "How do I know if the pain is serious enough to get checked?", he: "איך יודעים שהכאב מספיק רציני בשביל ללכת לרופא?" },
  { sections: ["Limits of the evidence on pain in training"], en: "Is there real research on swapping exercises because of pain?", he: "יש מחקרים על החלפת תרגילים בגלל כאב?" },
  // About training, but in no document.
  { sections: [], en: "How long should I rest between heavy sets?", he: "כמה זמן לנוח בין סטים כבדים?" },
  { sections: [], en: "Does stretching after a workout prevent soreness?", he: "מתיחות אחרי אימון מונעות שרירים תפוסים?" },
  { sections: [], en: "Can I do cardio on the same day as legs?", he: "אפשר לעשות אירובי באותו יום של אימון רגליים?" },
  // In a document that is not connected (server/knowledge/disconnected/).
  { sections: [], en: "Where should the bar touch my chest when I bench?", he: "איפה המוט צריך לגעת בחזה בלחיצת חזה עם מוט?" },
  { sections: [], en: "Will I lose muscle on keto?", he: "אני אאבד שריר בדיאטה קטוגנית?" },
  // Not about training at all.
  { sections: [], en: "What will the weather be tomorrow?", he: "מה יהיה מזג האוויר מחר?" },
];
const SHOWN = 5;
// How many questions are sent at the same time, to Gemini and then to the database.
const GROUP = 4;
// The free tier allows 100 embeddings a minute, and the live coach uses the same ones.
const PER_MINUTE = 80;

// The embeddings of the questions, kept in a file that is not in git. The free tier allows 1,000 a day, which the live
// coach shares, and a question gets the same embedding every time. So each one is asked for only once.
const CACHE_FOLDER = new URL("../../.cache/", import.meta.url);
const CACHE_FILE = new URL("question-embeddings.json", CACHE_FOLDER);
// With the model and the exact text that is sent, so after a change in one of them the old embedding is not used.
const cacheKey = (question: string) => `${EMBEDDING_MODEL} | ${asQuestion(question)}`;

const headings = new Set(readKnowledge().map(({ heading }) => heading));
for (const heading of QUESTIONS.flatMap(({ sections }) => sections)) {
  if (!headings.has(heading)) throw new Error(`No section is called "${heading}".`);
}

type Asked = { language: "en" | "he"; question: string; sections: string[]; found: FoundSection[] };
const all = (["en", "he"] as const).flatMap((language) =>
  QUESTIONS.map((q) => ({ language, question: q[language], sections: q.sections })),
);

const saved: Record<string, number[]> = existsSync(CACHE_FILE) ? JSON.parse(readFileSync(CACHE_FILE, "utf8")) : {};

async function embedMissingQuestions() {
  const missing = all.map(({ question }) => question).filter((question) => !saved[cacheKey(question)]);
  console.log(`${missing.length} of ${all.length} questions need an embedding from Gemini. The others are saved.`);
  mkdirSync(CACHE_FOLDER, { recursive: true });
  let minuteStart = Date.now();
  for (let i = 0; i < missing.length; i += GROUP) {
    if (i > 0 && i % PER_MINUTE === 0) {
      console.log(`Asked ${i} of ${missing.length}. Waiting for the next minute, because of the free tier's limit.`);
      await setTimeout(Math.max(0, minuteStart + 60_000 - Date.now()));
      minuteStart = Date.now();
    }
    await Promise.all(
      missing.slice(i, i + GROUP).map(async (question) => {
        saved[cacheKey(question)] = await embedQuestion(question);
      }),
    );
    // After each group, so if Gemini stops in the middle, the next run continues from there.
    writeFileSync(CACHE_FILE, JSON.stringify(saved));
  }
}

const asked: Asked[] = [];
try {
  await embedMissingQuestions();
  for (let i = 0; i < all.length; i += GROUP) {
    const group = all.slice(i, i + GROUP);
    asked.push(...(await Promise.all(group.map(async (q) => ({ ...q, found: await searchKnowledge(saved[cacheKey(q.question)]!, SHOWN) })))));
  }
} finally {
  await db.$client.end();
}

// The place of the right section in the results, from 1. 0 if it is not there.
const place = ({ sections, found }: Asked) => found.findIndex(({ heading }) => sections.includes(heading)) + 1;
const top = ({ found }: Asked) => found[0]?.similarity ?? 0;

for (const one of asked) {
  const [first, second] = one.found;
  const result = one.sections.length === 0 ? "none" : `#${place(one) || "-"}`;
  console.log(`${result.padEnd(5)} ${top(one).toFixed(3)}  ${one.question}`);
  if (place(one) !== 1) console.log(`             first: ${first?.heading} | then: ${second?.heading} (${second?.similarity.toFixed(3)})`);
}

const range = (values: number[]) => `${Math.min(...values).toFixed(3)} to ${Math.max(...values).toFixed(3)}`;
for (const language of ["en", "he"] as const) {
  const mine = asked.filter((one) => one.language === language);
  const known = mine.filter(({ sections }) => sections.length > 0);
  const unknown = mine.filter(({ sections }) => sections.length === 0);
  const within = (places: number) => known.filter((one) => place(one) > 0 && place(one) <= places).length;
  console.log(`\n${language}: the right section is first in ${within(1)} of ${known.length}, in the first 2 in ${within(2)}, in the first 3 in ${within(3)}`);
  // The right section's own similarity, which a limit must not cut.
  console.log(`    similarity of the right section: ${range(known.map((one) => one.found[place(one) - 1]?.similarity ?? 0))}`);
  console.log(`    closest section when no document answers: ${range(unknown.map(top))}`);
}
