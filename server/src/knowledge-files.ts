// Reads the documents in server/knowledge/ and splits them into sections. A section is what the search returns, so
// each one is written to be understood alone.
import { readdirSync, readFileSync } from "node:fs";
import type { KnowledgeSource } from "./knowledge-schema.js";

export interface KnowledgeSection {
  document: string;
  heading: string;
  content: string;
  sources: KnowledgeSource[];
}

const SOURCES_HEADING = "Sources";

// The form of a document: a title, a note about its status, sections that start with "## ", and last a "## Sources"
// section with a line for each source. A section that relies on sources ends with "Sources: [label], [label]".
// Anything else is a mistake in the document, and it stops here rather than reach the coach.
export function splitDocument(document: string, markdown: string): KnowledgeSection[] {
  const fail = (problem: string): never => {
    throw new Error(`${document}.md: ${problem}`);
  };

  // What is before the first section (the title and the status) is not knowledge, so it is dropped.
  const parts = markdown
    .split(/^## /m)
    .slice(1)
    .map((part) => {
      const [heading = "", ...lines] = part.split("\n");
      return { heading: heading.trim(), body: lines.join("\n").trim() };
    });

  const links = new Map<string, string>();
  for (const line of parts.find(({ heading }) => heading === SOURCES_HEADING)?.body.split("\n") ?? []) {
    const [, label, url] = /^- \[(.+?)\]: .*(https:\/\/\S+)$/.exec(line) ?? [];
    if (!label || !url) return fail(`cannot read the source "${line}"`);
    links.set(label, url);
  }

  const seen = new Set<string>();
  return parts
    .filter(({ heading }) => heading !== SOURCES_HEADING)
    .map(({ heading, body }) => {
      if (seen.has(heading)) fail(`two sections are called "${heading}"`);
      seen.add(heading);

      const [text = "", cited = "", ...rest] = body.split(/^Sources: /m);
      if (rest.length > 0) fail(`"${heading}" has more than one line of sources`);
      const sources = [...cited.matchAll(/\[(.+?)\]/g)].map(([, label = ""]) => ({
        label,
        url: links.get(label) ?? fail(`"${heading}" cites [${label}], which is not in the list of sources`),
      }));
      // The lines are cut only to be easy to read in the file. Paragraphs and lists stay.
      const content = text.trim().replace(/(?<!\n)\n(?!\n|- )/g, " ");
      if (!content) fail(`"${heading}" is empty`);
      return { document, heading, content, sources };
    });
}

// Only the files directly in the folder. Those in its subfolder `disconnected/` are kept, but the coach does not search them.
const folder = new URL("../knowledge/", import.meta.url);

export const readKnowledge = (): KnowledgeSection[] =>
  readdirSync(folder)
    .filter((file) => file.endsWith(".md"))
    .sort()
    .flatMap((file) => splitDocument(file.slice(0, -".md".length), readFileSync(new URL(file, folder), "utf8")));
