// Measures the search in the knowledge documents: fixed questions, and the section that should be found for each one.
// It reads the table in DATABASE_URL, changes nothing, and asks Gemini only for embeddings.
// Usage: npm run knowledge:check -w @training/server
import { setTimeout } from "node:timers/promises";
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
  { sections: ["Barbell Bench Press"], en: "Where should the bar touch my chest when I bench?", he: "איפה המוט צריך לגעת בחזה בלחיצת חזה עם מוט?" },
  { sections: ["Incline Barbell Bench Press"], en: "What bench angle for incline press with a barbell?", he: "באיזו זווית לשים את הספסל בלחיצה בשיפוע עם מוט?" },
  { sections: ["Dumbbell Bench Press"], en: "How do I get heavy dumbbells into position for a flat press?", he: "איך מרימים משקולות יד כבדות לתנוחה בלחיצת חזה שטוחה?" },
  { sections: ["Incline Dumbbell Press"], en: "How do I do an incline press with dumbbells?", he: "איך עושים לחיצת חזה בשיפוע עם משקולות יד?" },
  { sections: ["Machine Chest Press"], en: "How high should the seat be on the chest press machine?", he: "באיזה גובה לכוון את המושב במכונת לחיצת חזה?" },
  { sections: ["Cable Fly"], en: "Should the pulleys be high or low for chest crossovers?", he: "בפרפר בכבלים, הכבלים צריכים להיות גבוה או נמוך?" },
  { sections: ["Pec Deck Fly"], en: "How do I set up the butterfly machine?", he: "איך מכוונים את מכונת הפרפר?" },
  { sections: ["Dips"], en: "How deep should I go on parallel bars?", he: "כמה עמוק לרדת במקבילים?" },
  { sections: ["Push-Up"], en: "My hips sag when I do press-ups, what am I doing wrong?", he: "האגן שלי נופל בשכיבות סמיכה, מה אני עושה לא נכון?" },
  // About training, but in no document yet.
  { sections: [], en: "How long should I rest between heavy sets?", he: "כמה זמן לנוח בין סטים כבדים?" },
  { sections: [], en: "How many calories should I eat to gain weight?", he: "כמה קלוריות לאכול כדי לעלות במשקל?" },
  { sections: [], en: "Does stretching after a workout prevent soreness?", he: "מתיחות אחרי אימון מונעות שרירים תפוסים?" },
  { sections: [], en: "How do I keep my back straight in a deadlift?", he: "איך שומרים על גב ישר בדדליפט?" },
  // Not about training at all.
  { sections: [], en: "What will the weather be tomorrow?", he: "מה יהיה מזג האוויר מחר?" },
];
const SHOWN = 5;
// How many questions are sent at the same time.
const GROUP = 4;
// The free tier allows 100 embeddings a minute, and the live coach uses the same ones.
const PER_MINUTE = 80;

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
    if (i > 0 && i % PER_MINUTE === 0) {
      console.log(`Asked ${i} of ${all.length}. Waiting a minute, because of the free tier's limit.`);
      await setTimeout(60_000);
    }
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
