// Searches the knowledge documents by meaning. It only reads: the table is filled by the knowledge:index script.
import { asc, cosineDistance, eq } from "drizzle-orm";
import { db } from "./db.js";
import { EMBEDDING_MODEL, embedQuestion } from "./embeddings.js";
import { type KnowledgeSource, knowledgeChunks } from "./knowledge-schema.js";

// What the coach gets. Two sections were enough in all the fixed questions of knowledge:check but one, and the third is for
// wider questions. The similarity drops only what is clearly unrelated: a right section got as low as 0.628, and
// a question that no document answers got up to 0.711, so the coach must judge the rest by reading them.
const MAX_SECTIONS = 3;
const MIN_SIMILARITY = 0.6;

export interface FoundSection {
  document: string;
  heading: string;
  content: string;
  sources: KnowledgeSource[];
  // How close the section is to the question. 1 is the same meaning.
  similarity: number;
}

// The sections that are closest to the question, the closest first. There is always a closest one, also when no
// document answers the question, so the similarity must be checked too. It gets the question as an embedding, so that
// knowledge:check can use one that it saved.
export async function searchKnowledge(question: number[], limit: number): Promise<FoundSection[]> {
  const distance = cosineDistance(knowledgeChunks.embedding, question);
  const rows = await db
    .select({
      document: knowledgeChunks.document,
      heading: knowledgeChunks.heading,
      content: knowledgeChunks.content,
      sources: knowledgeChunks.sources,
      distance: distance.mapWith(Number),
    })
    .from(knowledgeChunks)
    // Numbers from another model cannot be compared to the question's.
    .where(eq(knowledgeChunks.embeddingModel, EMBEDDING_MODEL))
    .orderBy(asc(distance))
    .limit(limit);
  return rows.map(({ distance, ...section }) => ({ ...section, similarity: 1 - distance }));
}

export const findKnowledge = async (question: string): Promise<FoundSection[]> =>
  (await searchKnowledge(await embedQuestion(question), MAX_SECTIONS)).filter(({ similarity }) => similarity >= MIN_SIMILARITY);
