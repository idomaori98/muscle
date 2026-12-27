import { DAILY_QUESTION_LIMIT } from "@training/shared";
import { lt, sql } from "drizzle-orm";
import { db } from "./db.js";
import { coachUsage } from "./schema.js";

// Counts one question for today. Returns false, and counts nothing, when the user has already
// asked all of today's questions.
//
// It is one statement on purpose. Reading the counter and then writing it would let two
// questions sent at once both read 19 and both pass. Here the database locks the row, so the
// second one waits and sees the new number.
export async function countQuestion(userId: string): Promise<boolean> {
  const rows = await db
    .insert(coachUsage)
    // The database's clock, so all copies of the server agree on the day.
    .values({ userId, day: sql`(now() at time zone 'utc')::date`, questions: 1 })
    .onConflictDoUpdate({
      target: [coachUsage.userId, coachUsage.day],
      set: { questions: sql`${coachUsage.questions} + 1` },
      setWhere: lt(coachUsage.questions, DAILY_QUESTION_LIMIT),
    })
    .returning({ questions: coachUsage.questions });
  // At the limit the update is skipped, so no row comes back.
  return rows.length > 0;
}
