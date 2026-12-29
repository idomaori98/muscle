import type { CoachTurn, MemoryChange } from "@training/shared";
import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type { MemoryChanges } from "./coach-memory.js";
import { db } from "./db.js";
import { getMemoryChanges, saveMemoryChanges } from "./memory-store.js";
import { coachConversations, coachTurns } from "./schema.js";

const currentOf = (userId: string) =>
  and(eq(coachConversations.userId, userId), isNull(coachConversations.endedAt));

// The id of the user's current conversation, or null when the next question starts a new one.
export async function getCurrentConversationId(userId: string): Promise<string | null> {
  const [row] = await db
    .select({ id: coachConversations.id })
    .from(coachConversations)
    .where(currentOf(userId));
  return row?.id ?? null;
}

const turnColumns = {
  id: coachTurns.id,
  question: coachTurns.question,
  answer: coachTurns.answer,
  cut: coachTurns.cut,
};

// All the turns of the current conversation, oldest first, for the screen.
export async function getCurrentTurns(userId: string): Promise<CoachTurn[]> {
  const turns = await db
    .select(turnColumns)
    .from(coachTurns)
    .innerJoin(coachConversations, eq(coachTurns.conversationId, coachConversations.id))
    .where(currentOf(userId))
    .orderBy(asc(coachTurns.createdAt));
  const changes = await getMemoryChanges(db, userId, turns.map(({ id }) => id));
  return turns.map((turn) => ({ ...turn, memoryChanges: changes.get(turn.id) ?? [] }));
}

// A turn as its own table has it.
type SavedTurn = Omit<CoachTurn, "memoryChanges">;

// The last turns of one conversation, oldest first, for the model.
export async function getLastTurns(conversationId: string, limit: number): Promise<SavedTurn[]> {
  const newestFirst = await db
    .select(turnColumns)
    .from(coachTurns)
    .where(eq(coachTurns.conversationId, conversationId))
    .orderBy(desc(coachTurns.createdAt))
    .limit(limit);
  return newestFirst.reverse();
}

// Saves a question with its answer, and what the coach remembered or forgot because of it. `conversationId` is the conversation that was current when the question
// was asked. An answer takes seconds, and if the user started a new chat in between, it still belongs to
// the old one. Null means that there was none, so this creates it. Returns the changes in the memory as the user
// sees them.
export async function saveTurn(
  userId: string,
  conversationId: string | null,
  turn: Omit<SavedTurn, "id">,
  memoryChanges: MemoryChanges,
): Promise<MemoryChange[]> {
  return db.transaction(async (tx) => {
    let id = conversationId;
    if (!id) {
      // Two first questions sent at once: the unique index lets only one of them create the conversation. The
      // other one waits for it, inserts nothing, and finds it in the next query.
      await tx.insert(coachConversations).values({ userId }).onConflictDoNothing();
      const [current] = await tx
        .select({ id: coachConversations.id })
        .from(coachConversations)
        .where(currentOf(userId));
      if (!current) throw new Error("The conversation ended while its first turn was being saved");
      id = current.id;
    }
    const [saved] = await tx
      .insert(coachTurns)
      .values({ userId, conversationId: id, ...turn })
      .returning({ id: coachTurns.id });
    await saveMemoryChanges(tx, userId, saved!.id, memoryChanges);
    return (await getMemoryChanges(tx, userId, [saved!.id])).get(saved!.id) ?? [];
  });
}

// Ends the current conversation. With none it does nothing, so a second tap is harmless.
export async function endConversation(userId: string): Promise<void> {
  await db.update(coachConversations).set({ endedAt: new Date() }).where(currentOf(userId));
}
