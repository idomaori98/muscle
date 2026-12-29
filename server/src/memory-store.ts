// The coach's memory in the database. What may be saved is decided in coach-memory.ts.
import type { Memory, MemoryChange } from "@training/shared";
import { and, asc, eq, inArray, isNotNull, isNull, or, sql } from "drizzle-orm";
import type { MemoryChanges } from "./coach-memory.js";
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

// What the coach changed in its memory because of each of these questions, by the id of the question.
export async function getMemoryChanges(
  // The database, or a transaction that is already open.
  from: Pick<Tx, "select">,
  userId: string,
  turnIds: string[],
): Promise<Map<string, MemoryChange[]>> {
  const changes = new Map<string, MemoryChange[]>(turnIds.map((id) => [id, []]));
  if (turnIds.length === 0) return changes;
  // The facts that these questions created or ended.
  const rows = await from
    .select()
    .from(coachMemories)
    .where(
      and(
        eq(coachMemories.userId, userId),
        or(inArray(coachMemories.turnId, turnIds), inArray(coachMemories.endedTurnId, turnIds)),
      ),
    )
    .orderBy(asc(coachMemories.createdAt), asc(coachMemories.id));

  // A question that replaces a fact also ends the older one, so both are among the rows.
  const byId = new Map(rows.map((row) => [row.id, row]));
  const replacedIds = new Set(rows.map((row) => row.replacesId));
  for (const { id, fact, turnId, replacesId, endedAt, endedTurnId } of rows) {
    const before = replacesId === null ? undefined : byId.get(replacesId)?.fact;
    if (turnId !== null) {
      changes.get(turnId)?.push({
        id,
        kind: before === undefined ? "saved" : "replaced",
        fact,
        ...(before !== undefined && { before }),
        canUndo: endedAt === null,
      });
    }
    if (endedTurnId !== null && !replacedIds.has(id)) {
      changes.get(endedTurnId)?.push({ id, kind: "removed", fact, canUndo: true });
    }
  }
  return changes;
}

// Undoes one change. False when it does not fit the memory any more: a later question changed the fact again.
// A change that was already undone is fine, so a repeated request does no harm.
export async function undoMemoryChange(
  userId: string,
  id: string,
  kind: MemoryChange["kind"],
): Promise<boolean> {
  const mine = and(eq(coachMemories.userId, userId), eq(coachMemories.id, id));
  return db.transaction(async (tx) => {
    // Locked, so a question that changes the same fact now has to wait.
    const [row] = await tx.select().from(coachMemories).where(mine).for("update");
    if (kind === "removed") {
      if (!row) return false;
      if (row.endedAt === null) return true;
      const [newer] = await tx
        .select({ id: coachMemories.id })
        .from(coachMemories)
        .where(eq(coachMemories.replacesId, id));
      if (newer) return false;
      await tx.update(coachMemories).set({ endedAt: null, endedTurnId: null }).where(mine);
      return true;
    }

    // A new fact is really deleted, because the user says that it should not have been saved.
    if (!row) return true;
    if (row.endedAt !== null) return false;
    await tx.delete(coachMemories).where(mine);
    if (row.replacesId !== null) {
      await tx
        .update(coachMemories)
        .set({ endedAt: null, endedTurnId: null })
        .where(and(eq(coachMemories.userId, userId), eq(coachMemories.id, row.replacesId), isNotNull(coachMemories.endedAt)));
    }
    return true;
  });
}

// Really deletes a fact, because the user asked for it, and with it the older facts that it replaced one after the
// other. They are kept only for undo, and there is nothing left to undo. A fact that is already gone is fine.
export async function deleteMemory(userId: string, id: string): Promise<void> {
  await db.transaction(async (tx) => {
    // Locked first, as in undo, so the two cannot mix: an undo would bring back an older fact while it is deleted.
    const [row] = await tx
      .select({ id: coachMemories.id })
      .from(coachMemories)
      .where(and(eq(coachMemories.userId, userId), eq(coachMemories.id, id)))
      .for("update");
    if (!row) return;
    // `recursive` follows replaces_id from this fact to the one before it, and so on.
    await tx.execute(sql`
      with recursive chain as (
        select id, replaces_id from coach_memories where id = ${id} and user_id = ${userId}
        union
        select older.id, older.replaces_id
        from coach_memories older
        join chain on older.id = chain.replaces_id
        where older.user_id = ${userId}
      )
      delete from coach_memories where id in (select id from chain)`);
  });
}
