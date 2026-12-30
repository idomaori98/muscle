# Knowledge Documents (RAG)

> Status: live (2026-12-30) with three documents in `server/knowledge/`: `training-volume.md`, `supplements.md` and `exercises-chest.md`. The decisions are in
> "Decisions for B5" in `implementation-plan.md`. The code is the source of truth.

## Purpose

The coach answers general training questions from documents that we write and the owner approves, and not only from what the model
knows. It is general knowledge, the same for every user. What the coach remembers about one user is memory, which is separate.

The path: a document, split into sections, an embedding for each one, a search by meaning, and an answer.

## The documents

- **The form of a document:** a title, a note about its status, the sections, and last a `## Sources` list. A section ends with the sources that it
  relies on. The title, the status and the list are not saved as sections.
- **A section is a chunk.** A document is split at its `## ` headings, with no splitting by length and no overlap, because each section is written
  to be understood alone. `server/src/knowledge-files.ts` does it, and stops on a mistake in the document, such as a source that is cited and not listed.
- **Our own advice comes after "In practice: "**, in the same section, and has no source. The rest of the section is what the sources found.
- **The exercise documents only explain how to do each exercise,** as common coaching practice, with no sources and no `## Sources` list. There is a file for
  each muscle group, and a section for each exercise under its exact name in the library: what it trains, "Setup:", "Movement:", "Common mistakes:" and
  "When to choose it:", and where it helps also "Safety:", "Easier or harder:" or "Changing the angle:". They are not checked against studies, so the
  owner's reading is the main check. The tool still sends them as `findings`, so the coach may call them research.
- **Written in English,** in our own words. The volume and supplement documents are based on published studies and reviews: every source was at least read as an abstract, and its link was checked.

## Adding a document

1. Write a draft with its sources. The owner reads and approves it, and only then does it go on.
2. Look at the sections with `npm run knowledge:index -w @training/server -- --show`.
3. Add its topics to `KNOWLEDGE_TOPICS` in `server/src/coach-tools.ts`. Otherwise the model does not search for them.
   Name also the problems that a section answers, and not only its subject: asked about shoulder pain in the bench press, the coach did not search until the
   topic said so.
4. Add questions in English and Hebrew to `server/src/scripts/check-knowledge-search.ts`. Some of its questions that have no answer now (rest,
   calories, deadlift technique) will get one.
5. Run `knowledge:index`, which fills the real table, then `knowledge:check`, and ask with `coach:ask`. Wait a minute between the first two:
   the free tier allows 100 embeddings a minute. Ask only a few questions at a time, for the same kind of reason.
6. Commit, and push when the owner says so. The table is shared with the live site, so a changed section is live before the push.

## Embeddings and the table

- **The embedding** is made from the heading and the text (`server/src/embeddings.ts`). `gemini-embedding-2` has no setting for the kind of text, so it is
  written in the text itself, in the form that Google's docs give for a document. A question has its own form.
- **`npm run knowledge:index`** fills `knowledge.chunks`. It compares the files to the table, sends only new and changed sections, and deletes
  those that are gone. Each section is saved at once, so a run that failed continues from where it stopped. It loads every file in `server/knowledge/`, also a draft, so it
  runs only after the owner approved the document.

The table is described in `data-model.md`.

## The search

- **The search** (`server/src/knowledge-store.ts`) makes an embedding of the question and returns the sections with the closest ones, with
  their similarity. It compares only rows of the same embedding model.
- **`npm run knowledge:check`** measures it on 48 fixed questions, each in English and in Hebrew: 43 with a section that answers, one for each
  section, and 5 that no document answers. On 2026-12-30, with 43 sections, the right section was first in 83 of 86, and in the first 3 in all
  86, although the documents are in English. Past 80 questions the script waits a minute, because of the free tier's limit.
- **Exercise sections crowd each other.** They are similar, and only 3 are returned. After the chest exercises were added, the Hebrew question
  whether the bench press counts for the triceps too found the right section only third, and before that it was first. In one try the coach
  searched in other words, missed that section, and did not say that it counts as half a set. Measure this again with each new muscle group.
- **The similarity alone cannot tell that there is no answer.** The right section got 0.657 to 0.837, and the closest one to a question with no answer
  0.495 to 0.711. So a limit can only drop what is clearly unrelated, and the model has to judge the rest.
- **The form of the question** was compared on the first document's questions. "Question answering" had all in the first 2. "Search result" missed
  one, and the question as it is missed one and was weaker in Hebrew. The differences are small, and so is the test.

## The coach's tool

- **The tool** returns at most 3 sections with a similarity of at least 0.6. Its description lists what the documents cover (`KNOWLEDGE_TOPICS` in
  `server/src/coach-tools.ts`), so that the model does not spend a call on a search that cannot help.
- **It all stays behind the scenes** (the owner, 2026-12-30). The user sees no links and no names of studies, so the model does not get the sources at all.
  When it got them and was told to name them only if asked, it copied the names from earlier answers, and once made up researchers. Asked what an
  answer is based on, it says that it is published research and that it cannot point to a specific study.
- **The sources stay in the documents and in the table,** for whoever writes and checks a document.
- **Our own advice is sent apart from the findings,** so that the model does not present it as something that studies found.
- **A short follow-up needs its own search.** "And for strength?" after a question about growth was once answered with no search, and against the document. The
  instructions now say so.
- **A search costs about twice as much as an answer without one:** 2 calls and about 12,000 tokens, against 1 call and about 6,000. What it gives is answers that
  follow a text that the owner approved.
- **If the search fails, the coach still answers,** from general knowledge. The other tools read the user's data, so there a failure
  stops the answer.
- **The answers can still differ from the document.** On 2026-12-30 the coach gave a weekly number of sets for strength that is not in it, in several tries, and
  added small details of its own to an exercise. So write the numbers and positions that matter exactly.

## Related documentation

- [agent.md](agent.md)
- [data-model.md](data-model.md)
- [implementation-plan.md](implementation-plan.md)
