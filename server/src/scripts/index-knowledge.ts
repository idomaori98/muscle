// Fills the table `knowledge.chunks` from the documents in server/knowledge/. Only new and changed sections are sent to
// Gemini, and sections that are no longer in the files are deleted, so it is safe to run again.
// Usage: npm run knowledge:index -w @training/server
// With --show it only prints the sections, with no call to Gemini and no database.
import { isDeepStrictEqual } from "node:util";
import { eq } from "drizzle-orm";
import { EMBEDDING_MODEL, embedSection } from "../embeddings.js";
import { readKnowledge } from "../knowledge-files.js";
import { knowledgeChunks } from "../knowledge-schema.js";

const sections = readKnowledge();
// Otherwise a wrong folder would empty the table.
if (sections.length === 0) throw new Error("No sections were found in server/knowledge/.");

if (process.argv.includes("--show")) {
  for (const { document, heading, content, sources } of sections) {
    console.log(`--- ${document} / ${heading}\n${content}\n[${sources.map(({ label }) => label).join(", ")}]\n`);
  }
  console.log(`${sections.length} sections.`);
} else {
  // Loaded only here, because it stops without a DATABASE_URL.
  const { db } = await import("../db.js");
  try {
    const rows = await db
      .select({
        id: knowledgeChunks.id,
        document: knowledgeChunks.document,
        heading: knowledgeChunks.heading,
        content: knowledgeChunks.content,
        sources: knowledgeChunks.sources,
        embeddingModel: knowledgeChunks.embeddingModel,
      })
      .from(knowledgeChunks);
    const left = new Map(rows.map((row) => [`${row.document}/${row.heading}`, row]));

    const counts = { added: 0, updated: 0, unchanged: 0, deleted: 0 };
    for (const section of sections) {
      const key = `${section.document}/${section.heading}`;
      const row = left.get(key);
      left.delete(key);

      const wanted = { ...section, embeddingModel: EMBEDDING_MODEL };
      if (row && isDeepStrictEqual(row, { id: row.id, ...wanted })) {
        counts.unchanged++;
        continue;
      }
      // Saved one by one, so if Gemini stops in the middle, the next run continues from there.
      const values = { ...wanted, embedding: await embedSection(section.heading, section.content) };
      await db
        .insert(knowledgeChunks)
        .values(values)
        .onConflictDoUpdate({ target: [knowledgeChunks.document, knowledgeChunks.heading], set: values });
      counts[row ? "updated" : "added"]++;
      console.log(`${row ? "Updated" : "Added"}: ${key}`);
    }

    // What is left in the map is in the table and not in the files.
    for (const [key, { id }] of left) {
      await db.delete(knowledgeChunks).where(eq(knowledgeChunks.id, id));
      counts.deleted++;
      console.log(`Deleted: ${key}`);
    }
    console.log(Object.entries(counts).map(([what, count]) => `${count} ${what}`).join(", "));
  } finally {
    // Otherwise the script would never exit.
    await db.$client.end();
  }
}
