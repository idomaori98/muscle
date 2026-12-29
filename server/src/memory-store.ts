// The coach's memory in the database. What may be saved is decided in coach-memory.ts.
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import type { Memory, MemoryChanges } from "./coach-memory.js";
import { db } from "./db.js";
import type { Tx } from "./plan-store.js";
import { coachMemories } from "./schema.js";

const currentOf = (userId: string) => and(eq(coachMemories.userId, userId), isNull(coachMemories.endedAt));

// What the coach remembers now, oldest first.
export async function listMemories(userId: string): Promise<Memory[]> {
  const rows = await db
    .select({
      id: coachMemories.id,
      kind: coachMemories.kind,
      fact: coachMemories.fact,
      createdAt: coachMemories.createdAt,
    })
    .from(coachMemories)
    .where(currentOf(userId))
    // Facts of one question have the same time, so the id keeps their order the same in every read.
    .orderBy(asc(coachMemories.createdAt), asc(coachMemories.id));
  return rows.map(({ createdAt, ...memory }) => ({ ...memory, saidAt: createdAt.toISOString() }));
}

// Saves the changes of one question. Inside the transaction that saves the question itself, so there is never a
// change that the user cannot see next to an answer.
export async function saveMemoryChanges(
  tx: Tx,
  userId: string,
  turnId: string,
  { saved, forgottenIds }: MemoryChanges,
): Promise<void> {
  const endingIds = [...forgottenIds, ...saved.flatMap(({ replacesId }) => replacesId ?? [])];
  // An answer takes seconds, and in between the user may have deleted one of these facts, or another
  // question may have ended it. Only the ones that this question really ended can be undone by it.
  const ended =
    endingIds.length === 0
      ? []
      : await tx
          .update(coachMemories)
          .set({ endedAt: new Date(), endedTurnId: turnId })
          .where(and(currentOf(userId), inArray(coachMemories.id, endingIds)))
          .returning({ id: coachMemories.id });
  if (saved.length === 0) return;
  await tx.insert(coachMemories).values(
    saved.map(({ kind, fact, replacesId }) => ({
      userId,
      kind,
      fact,
      turnId,
      replacesId: ended.some(({ id }) => id === replacesId) ? replacesId : null,
    })),
  );
}
