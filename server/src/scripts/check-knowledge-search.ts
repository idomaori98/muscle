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
  { sections: ["Protein powder", "How much protein a day to build muscle"], en: "How much protein do I need per day?", he: "כמה חלבון צריך ביום?" },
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
  { sections: ["Deadlift"], en: "How do I keep my back straight in a deadlift?", he: "איך שומרים על גב ישר בדדליפט?" },
  { sections: ["Pull-Up"], en: "I can only do three pull-ups with my palms facing away, how do I get to more?", he: "אני מצליח רק שלושה מתח באחיזה עליונה, איך מתקדמים?" },
  { sections: ["Chin-Up"], en: "Is it better for my biceps to do pull-ups with my palms facing me?", he: "מתח באחיזה תחתונה, עם כפות הידיים אליי, עובד יותר על היד הקדמית?" },
  { sections: ["Lat Pulldown"], en: "Should I pull the pulldown bar behind my neck or to my chest?", he: "בפולי עליון, למשוך את המוט מאחורי הצוואר או לחזה?" },
  { sections: ["Straight-Arm Pulldown"], en: "How do I do a pulldown with straight arms at the cable?", he: "איך עושים פולי עליון עם ידיים ישרות?" },
  { sections: ["Barbell Row"], en: "How far should I bend over when I row with a barbell?", he: "כמה להתכופף קדימה בחתירה עם מוט?" },
  { sections: ["Dumbbell Row"], en: "How do I row one arm at a time with my knee on a bench?", he: "איך עושים חתירה ביד אחת עם משקולת וברך על הספסל?" },
  { sections: ["Seated Cable Row"], en: "Should I rock my body when I row at the low cable?", he: "בחתירה בכבל בישיבה, מותר להתנדנד עם הגוף?" },
  { sections: ["Chest-Supported Row"], en: "Which row can I do when my lower back is tired from deadlifts?", he: "איזו חתירה לעשות כשהגב התחתון עייף מהדדליפט?" },
  { sections: ["Back Extension"], en: "How high should I come up on the hyperextension bench?", he: "עד איזה גובה לעלות בפשיטת גב על הספסל?" },
  { sections: ["Barbell Shrug"], en: "Should I roll my shoulders when I shrug a barbell?", he: "במשיכת כתפיים לטרפז עם מוט, צריך לסובב את הכתפיים?" },
  { sections: ["Dumbbell Shrug"], en: "How do I train my traps with dumbbells?", he: "איך מאמנים טרפזים עם משקולות יד?" },
  { sections: ["Overhead Press"], en: "I lean back when I press the bar overhead standing, how do I fix it?", he: "אני נשען אחורה בלחיצת כתפיים עם מוט בעמידה, איך מתקנים?" },
  { sections: ["Dumbbell Shoulder Press"], en: "What bench angle for a seated shoulder press with dumbbells?", he: "באיזו זווית לשים את הספסל בלחיצת כתפיים עם משקולות יד?" },
  { sections: ["Machine Shoulder Press"], en: "How do I set the seat on the shoulder press machine?", he: "איך מכוונים את המושב במכונת לחיצת כתפיים?" },
  { sections: ["Dumbbell Lateral Raise"], en: "How high should I raise the dumbbells to the sides?", he: "עד איזה גובה להרים את המשקולות בהרחקה לצדדים?" },
  { sections: ["Cable Lateral Raise"], en: "How do I do side raises with a cable?", he: "איך עושים הרחקה לצד בכבל?" },
  { sections: ["Reverse Pec Deck"], en: "How do I use the butterfly machine for my rear delts?", he: "איך עובדים על כתף אחורית במכונת הפרפר ההפוכה?" },
  { sections: ["Face Pull"], en: "Where should I pull the rope in face pulls?", he: "לאן למשוך את החבל בפייס פול?" },
  { sections: ["Barbell Curl"], en: "I swing my body when I curl a straight bar, what should I do?", he: "אני מתנדנד בכפיפת מרפקים עם מוט ישר, מה לעשות?" },
  { sections: ["EZ-Bar Curl", "Wrist pain in presses, curls and the front squat"], en: "My wrists hurt when I curl a straight bar, is the bent bar better?", he: "כואבים לי שורשי כף היד בכפיפה עם מוט ישר, מוט W עדיף?" },
  { sections: ["Dumbbell Curl"], en: "When do I turn my palms up in a dumbbell curl?", he: "מתי מסובבים את כף היד בכפיפת מרפקים עם משקולות יד?" },
  { sections: ["Incline Dumbbell Curl"], en: "How do I do biceps curls lying back on an incline bench?", he: "איך עושים כפיפת מרפקים בשכיבה על ספסל משופע?" },
  { sections: ["Hammer Curl"], en: "What do curls with the thumbs up train?", he: "על מה עובדת כפיפת פטישים?" },
  { sections: ["Cable Curl"], en: "How far from the pulley should I stand for biceps curls?", he: "כמה רחוק מהפולי לעמוד בכפיפת מרפקים בכבל?" },
  { sections: ["Preacher Curl"], en: "How do I sit at the preacher bench?", he: "איך יושבים נכון בכיסא כומר?" },
  { sections: ["Close-Grip Bench Press"], en: "How narrow should my hands be on the bench press for triceps?", he: "כמה צרה צריכה להיות האחיזה בלחיצת חזה צרה ליד אחורית?" },
  { sections: ["Triceps Pushdown"], en: "My elbows move when I push the rope down for triceps, is that bad?", he: "המרפקים שלי זזים בפשיטת מרפקים בפולי עליון, זה לא טוב?" },
  { sections: ["Overhead Triceps Extension"], en: "How do I train the long head of the triceps with the arms over my head?", he: "איך עושים פשיטת מרפקים מעל הראש לראש הארוך?" },
  { sections: ["Skull Crusher"], en: "Where do I lower the bar in a lying triceps extension?", he: "לאן מורידים את המוט בפשיטת מרפקים בשכיבה?" },
  { sections: ["Barbell Back Squat"], en: "My knees cave in when I squat, what should I do?", he: "הברכיים שלי קורסות פנימה בסקוואט, מה לעשות?" },
  { sections: ["Front Squat"], en: "The bar rolls off my shoulders in a front squat, why?", he: "המוט מתגלגל לי מהכתפיים בסקוואט קדמי, למה?" },
  { sections: ["Leg Press"], en: "Where should I put my feet on the leg press?", he: "איפה לשים את הרגליים בלחיצת רגליים?" },
  { sections: ["Hack Squat"], en: "How deep should I go on the hack squat machine?", he: "כמה עמוק לרדת במכונת האק סקוואט?" },
  { sections: ["Leg Extension", "Knee pain in the squat, lunges and the leg extension"], en: "My knees hurt when I straighten my legs on the machine, what can I change?", he: "כואבות לי הברכיים בפשיטת ברכיים במכונה, מה לשנות?" },
  { sections: ["Bulgarian Split Squat"], en: "How far from the bench should I stand with my back foot on it?", he: "בסקוואט בולגרי, כמה רחוק מהספסל לעמוד?" },
  { sections: ["Walking Lunge"], en: "How long should my steps be in lunges?", he: "כמה ארוכים צריכים להיות הצעדים במכרעים בהליכה?" },
  { sections: ["Romanian Deadlift"], en: "How low should the bar go in an RDL?", he: "עד לאן להוריד את המוט בדדליפט רומני?" },
  { sections: ["Lying Leg Curl"], en: "My hips lift off the pad when I curl my legs lying face down, why?", he: "האגן עולה לי מהכרית בכפיפת ברכיים בשכיבה, למה?" },
  { sections: ["Seated Leg Curl"], en: "How do I set up the seated hamstring curl machine?", he: "איך מכוונים את מכונת כפיפת הברכיים בישיבה?" },
  { sections: ["Hip Thrust"], en: "Where should the bench touch my back in a hip thrust?", he: "איפה הספסל צריך לגעת בגב בהיפ תראסט?" },
  { sections: ["Hip Abduction"], en: "How do I use the machine where you push your knees apart?", he: "איך עובדים במכונה שפותחים בה את הרגליים לצדדים?" },
  { sections: ["Standing Calf Raise"], en: "If I do one calf exercise, which one?", he: "אם עושים רק תרגיל אחד לתאומים, איזה?" },
  { sections: ["Seated Calf Raise"], en: "What does the calf machine with bent knees train?", he: "על מה עובדת הרמת עקבים בישיבה?" },
  { sections: ["Hanging Leg Raise"], en: "How do I stop swinging when I lift my legs from the bar?", he: "איך מפסיקים להתנדנד בהרמת רגליים בתלייה על מתח?" },
  { sections: ["Cable Crunch"], en: "How do I do kneeling crunches with a rope?", he: "איך עושים כפיפות בטן בכבל על הברכיים?" },
  { sections: ["Ab Wheel Rollout"], en: "My lower back hurts with the ab wheel, what am I doing wrong?", he: "כואב לי הגב התחתון עם גלגל הבטן, מה אני עושה לא נכון?" },
  { sections: ["Plank"], en: "How long should I hold a plank?", he: "כמה זמן להחזיק פלאנק?" },
  { sections: ["Wrist Curl"], en: "How do I get bigger forearms?", he: "איך מגדילים את האמות?" },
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
  { sections: ["How many calories to maintain your weight"], en: "How do I find out how much I should eat to stay at the same weight?", he: "איך יודעים כמה לאכול כדי להישאר באותו משקל?" },
  { sections: ["How many calories to gain muscle (bulking)"], en: "How many calories should I eat to gain weight?", he: "כמה קלוריות לאכול כדי לעלות במשקל?" },
  { sections: ["How fast to gain weight when bulking"], en: "I gained 2 kg this month on a bulk, is that too much?", he: "עליתי 2 קילו החודש במסה, זה יותר מדי?" },
  { sections: ["How many calories to lose fat, and how fast (cutting)"], en: "How big should my deficit be so I do not lose muscle?", he: "כמה גדול צריך להיות הגירעון כדי לא לאבד שריר?" },
  { sections: ["Can you build muscle and lose fat at the same time (recomposition)"], en: "Can I get leaner and bigger together, without bulking?", he: "אפשר גם לרדת באחוזי שומן וגם לעלות בשריר ביחד?" },
  { sections: ["How much protein a day to build muscle"], en: "I weigh 75 kg and want to grow, how many grams of protein should I get?", he: "אני שוקל 75 קילו ורוצה לגדול, כמה גרם חלבון לאכול?" },
  { sections: ["How much protein when losing fat"], en: "Should I eat more protein while I am cutting?", he: "צריך לאכול יותר חלבון בזמן חיטוב?" },
  { sections: ["How much protein in one meal, and how many meals"], en: "Is it a waste to eat 60 grams of protein at once?", he: "זה בזבוז לאכול 60 גרם חלבון בבת אחת?" },
  { sections: ["When to eat protein: before or after a workout"], en: "Do I have to eat right after I train?", he: "חייבים לאכול מיד אחרי האימון?" },
  { sections: ["Protein before sleep"], en: "Should I have cottage cheese at night before bed?", he: "כדאי לאכול קוטג' בלילה לפני השינה?" },
  { sections: ["Building muscle on a vegan or vegetarian diet"], en: "I do not eat meat or dairy, can I still get big?", he: "אני לא אוכל בשר ומוצרי חלב, אפשר בכל זאת לגדול?" },
  { sections: ["How many carbs for lifting"], en: "Do I need a lot of rice and pasta to be strong?", he: "צריך הרבה אורז ופסטה כדי להיות חזק?" },
  { sections: ["What to eat before a workout"], en: "What is a good meal an hour before the gym?", he: "מה כדאי לאכול שעה לפני חדר כושר?" },
  { sections: ["Training on an empty stomach (fasted)"], en: "I lift at 6 am without breakfast, is that bad?", he: "אני מתאמן בשש בבוקר בלי ארוחת בוקר, זה רע?" },
  { sections: ["How much fat to eat"], en: "How many grams of fat should my diet have?", he: "כמה גרם שומן צריך בתפריט?" },
  { sections: ["How to set calories, protein, fat and carbs (macros)"], en: "How do I calculate my macros?", he: "איך מחשבים מאקרו?" },
  { sections: ["Keto and low-carb diets for lifters"], en: "Will I lose muscle on keto?", he: "אני אאבד שריר בדיאטה קטוגנית?" },
  { sections: ["Intermittent fasting and muscle"], en: "Can I do 16:8 and still build muscle?", he: "אפשר לעשות צום 16:8 ועדיין לבנות שריר?" },
  { sections: ["Diet breaks and refeeds"], en: "I have been dieting for three months, should I take a week off the diet?", he: "אני בדיאטה כבר שלושה חודשים, כדאי לקחת הפסקה של שבוע?" },
  { sections: ["Why the weight does not go down, and counting calories"], en: "I eat very little and the scale does not move, why?", he: "אני אוכל ממש מעט והמשקל לא זז, למה?" },
  { sections: ["Which foods to choose, and staying full in a cut"], en: "I am always hungry on my diet, what should I eat?", he: "אני כל הזמן רעב בדיאטה, מה כדאי לאכול?" },
  { sections: ["How much water to drink"], en: "Does being dehydrated make me weaker in the gym?", he: "אם לא שתיתי מספיק אני אהיה חלש יותר באימון?" },
  { sections: ["Alcohol and muscle"], en: "Will a few beers after training ruin my gains?", he: "כמה בירות אחרי אימון יהרסו לי את ההתקדמות?" },
  { sections: ["Eating too little, and when to see a professional"], en: "I am dieting hard and my period stopped, what should I do?", he: "אני בדיאטה קשה והמחזור שלי נעלם, מה לעשות?" },
  { sections: ["Limits of the evidence on nutrition"], en: "How reliable are studies about diet and lifting?", he: "כמה אפשר לסמוך על מחקרים על תזונה ואימוני כוח?" },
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
