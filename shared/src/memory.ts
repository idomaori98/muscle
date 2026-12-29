// The coach's memory of the user: personal facts that it saves by itself.
import { z } from "zod";

// A closed list, so that a fact of any other kind has nowhere to go.
export const MEMORY_KINDS = ["injury", "equipment", "schedule", "goal", "preference"] as const;

export type MemoryKind = (typeof MEMORY_KINDS)[number];

export interface Memory {
  id: string;
  kind: MemoryKind;
  // One short sentence, in the user's language.
  fact: string;
  // When the user said it.
  saidAt: string;
}

// The reply of GET /coach/memories: everything that the coach remembers now, oldest first.
export interface MemoryList {
  memories: Memory[];
}

// What the coach changed in its memory because of one question. It does it by itself, so the user sees every change
// under the answer and can undo it.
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
