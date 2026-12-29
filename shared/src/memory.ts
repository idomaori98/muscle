// What the coach changed in its memory of the user because of one question. The coach does it by itself, so the
// user sees every change under the answer and can undo it.
import { z } from "zod";

// `saved`: a new fact. `replaced`: a new fact instead of an older one. `removed`: an older fact that is over.
export const MEMORY_CHANGE_KINDS = ["saved", "replaced", "removed"] as const;

export interface MemoryChange {
  // The fact: the new one, or the one that was removed.
  id: string;
  kind: (typeof MEMORY_CHANGE_KINDS)[number];
  fact: string;
  // Only for `replaced`: the older fact.
  before?: string;
  // False once a later question changed the same fact again. Then only the later change can be undone.
  canUndo: boolean;
}

// The body of POST /coach/memories/:id/undo. The kind is needed because one fact can be saved in one question and
// removed in a later one. It also makes a second tap harmless: without it, undoing a removal twice would first bring
// the fact back and then delete it.
export const undoMemoryChangeSchema = z.object({ kind: z.enum(MEMORY_CHANGE_KINDS) });
