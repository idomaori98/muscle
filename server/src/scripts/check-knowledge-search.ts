// Measures the search in the knowledge documents: fixed questions, and the section that should be found for each one.
// It reads the table in DATABASE_URL, changes nothing, and asks Gemini only for embeddings.
// Usage: npm run knowledge:check -w @training/server
import { db } from "../db.js";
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
  // About training, but in no document yet.
  { sections: [], en: "How much creatine should I take?", he: "כמה קריאטין לקחת?" },
  { sections: [], en: "How long should I rest between heavy sets?", he: "כמה זמן לנוח בין סטים כבדים?" },
  { sections: [], en: "How much protein do I need per day?", he: "כמה חלבון צריך ביום?" },
  { sections: [], en: "How do I keep my back straight in a deadlift?", he: "איך שומרים על גב ישר בדדליפט?" },
  // Not about training at all.
  { sections: [], en: "What will the weather be tomorrow?", he: "מה יהיה מזג האוויר מחר?" },
];
const SHOWN = 5;
// How many questions are sent at the same time.
const GROUP = 4;

const headings = new Set(readKnowledge().map(({ heading }) => heading));
for (const heading of QUESTIONS.flatMap(({ sections }) => sections)) {
  if (!headings.has(heading)) throw new Error(`No section is called "${heading}".`);
}

type Asked = { language: "en" | "he"; question: string; sections: string[]; found: FoundSection[] };
const asked: Asked[] = [];
try {
  const all = (["en", "he"] as const).flatMap((language) =>
    QUESTIONS.map((q) => ({ language, question: q[language], sections: q.sections })),
  );
  for (let i = 0; i < all.length; i += GROUP) {
    const group = all.slice(i, i + GROUP);
    asked.push(...(await Promise.all(group.map(async (q) => ({ ...q, found: await searchKnowledge(q.question, SHOWN) })))));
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
