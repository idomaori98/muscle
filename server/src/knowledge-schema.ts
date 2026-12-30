import { jsonb, pgSchema, text, unique, uuid, vector } from "drizzle-orm/pg-core";

// General knowledge, the same for every user. It has its own database schema and its own file, with no
// links to the app's tables, so that it can be rebuilt or moved without touching them.
export const knowledge = pgSchema("knowledge");

// How many numbers an embedding has. The column has this fixed size, so changing it needs a migration.
export const EMBEDDING_SIZE = 768;

// A source that a section relies on, for whoever writes and checks the documents. The user does not see it.
export interface KnowledgeSource {
  // As it is written in the document, such as "ACSM 2026".
  label: string;
  url: string;
}

// One section of a document in server/knowledge/, which is what a search returns. A script writes these rows
// from the files. The files are the source of truth, so the table can be emptied and filled again.
export const knowledgeChunks = knowledge.table(
  "chunks",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // The file's name without ".md", such as "training-volume".
    document: text("document").notNull(),
    heading: text("heading").notNull(),
    content: text("content").notNull(),
    // Empty when the section is only our own advice.
    sources: jsonb("sources").$type<KnowledgeSource[]>().notNull(),
    // The meaning of the section as numbers. Sections with a close meaning have close numbers.
    embedding: vector("embedding", { dimensions: EMBEDDING_SIZE }).notNull(),
    // Numbers from two models cannot be compared, so a row from an older model must be found and made again.
    embeddingModel: text("embedding_model").notNull(),
  },
  // Also what the script looks for, to know if a section is new.
  (t) => [unique("chunks_document_heading").on(t.document, t.heading)],
  // No index on `embedding`: with a few hundred rows, comparing the question to all of them is fast and never misses.
);
