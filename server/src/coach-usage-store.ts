import { DAILY_QUESTION_LIMIT } from "@training/shared";
import { and, eq, lt, sql } from "drizzle-orm";
import { db } from "./db.js";
import { coachUsage } from "./schema.js";

// Counts one question for today, and returns the day it was counted on. Returns null, and counts nothing, when the user has already
// asked all of today's questions.
//
// It is one statement on purpose. Reading the counter and then writing it would let two
// questions sent at once both read 19 and both pass. Here the database locks the row, so the
// second one waits and sees the new number.
export async function countQuestion(userId: string): Promise<string | null> {
  const rows = await db
    .insert(coachUsage)
    // The database's clock, so all copies of the server agree on the day.
    .values({ userId, day: sql`(now() at time zone 'utc')::date`, questions: 1 })
    .onConflictDoUpdate({
      target: [coachUsage.userId, coachUsage.day],
      set: { questions: sql`${coachUsage.questions} + 1` },
      setWhere: lt(coachUsage.questions, DAILY_QUESTION_LIMIT),
    })
    .returning({ day: coachUsage.day });
  // At the limit the update is skipped, so no row comes back.
  return rows[0]?.day ?? null;
}

// Takes back one counted question, because it got no answer. By the day it was counted on, which may
// not be today if it was asked just before midnight.
export async function giveBackQuestion(userId: string, day: string): Promise<void> {
  const counter = and(eq(coachUsage.userId, userId), eq(coachUsage.day, day));
  await db.transaction(async (tx) => {
    // The lock makes another question of this user wait, so the number cannot change in between.
    const [row] = await tx
      .select({ questions: coachUsage.questions })
      .from(coachUsage)
      .where(counter)
      .for("update");
    if (!row) return;
    // A counter is always above 0 (a check in the table), so the only question is a deleted row.
    if (row.questions === 1) await tx.delete(coachUsage).where(counter);
    else await tx.update(coachUsage).set({ questions: row.questions - 1 }).where(counter);
  });
}
