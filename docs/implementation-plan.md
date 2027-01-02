# Implementation Plan

> Status as of 2027-01-02: A0 to A3, A5 and B1 to B3 are done and live. B4 is built and live too. B5 is live with documents about volume, supplements, progression and pain in an exercise (see "Next steps for B5"). Update the progress column as milestones finish.

## Purpose

This file tracks the agreed build order, the progress, the next step, and the
decisions: which are approved, which are only proposals, and which are still open.

## How we build

- Each milestone is split into very small sub-steps. The owner reviews each sub-step
  before the next one starts, and decides when each milestone starts.
- For a step, the usual cycle is: build and test locally, explain it in Hebrew, wait for
  the owner's approval, commit, then push when the owner says so, then check the live
  site (the API with `curl`, the client in a browser at phone size).
- **Verification:** in phase A, demo each flow on a phone (or a browser in mobile mode).
  In phase B, ask the agent a fixed set of
  questions and check that it called the right tool, retrieved the right passage, or
  remembered the right fact.
- The owner types secrets (such as `DATABASE_URL`) into `server/.env` and into Vercel
  themselves. `server/.env` is git-ignored.
- **Testing writes:** development and the live site share one database, and the data is real.
  So a test that saves or deletes runs inside a transaction that is rolled
  back, against a mocked response, or against a temporary database: PGlite (Postgres in
  memory, installed outside the repo, with `@electric-sql/pglite-pgvector`) with the files of `server/drizzle/` applied. It never
  leaves test rows behind. A test server runs on its own port, never 3001, where the owner's dev
  server uses the real database. The test first checks that the process on that port is the one
  it started; the "listening" log line does not prove it, because Express 5 prints it also when
  the port is taken. A test that must not call Gemini runs against a
  made-up local server, with its address in `GOOGLE_GEMINI_BASE_URL`. PGlite needs `?max=1&fetch_types=false` in the connection string: all its connections share one session, and
  without the second option the first query with a `vector` breaks. To test the search or the coach on other documents, run PGlite inside the
  same process instead, with a module hook that replaces `server/src/db.ts` (also outside the repo). Over a connection, without `fetch_types=false`, the long search queries failed.

## Next steps

Phase A is done: A5 (accounts and the profile) is built and live (2026-12-26). How it works is
in `code-structure.md`; the reasons are in "Decisions for A5" and "Decisions for the profile".
Guest mode with ready-made plans is built and live (2026-12-26, see "Decisions for guest mode").
B1, the first model call, is built and live (2026-12-27): the Coach screen, `POST /coach/ask` and a
daily limit. The owner asked from the live site and got an answer. The reasons are in "Decisions for
the agent" and "Decisions for the daily limit".

B2, tools, is built and live (2026-12-27), with fixes after the owner's first tries (2026-12-28, live).
B3, chat, is built and live (2026-12-28). See "Decisions for the conversation" and "Open questions for B3". The steps:

1. The coach gets the earlier messages, tried from the terminal with `coach:ask -- --chat`. Done
   (2026-12-28).
2. The tables `coach_conversations` and `coach_turns` (migration 0012). Done (2026-12-28):
   checked on a temporary database, then applied to the real one.
3. The endpoints: ask inside a conversation, read the current one, start a new one. Done and live (2026-12-28),
   checked with Gemini and a temporary database.
4. The chat on the Coach screen, and no more single-question instruction. Done and live (2026-12-28), checked in a phone-sized
   browser with Gemini and a temporary database. Not checked: a question on the
   live site, and a real phone, above all how the box moves with the keyboard.
5. Proposing a whole new plan (see "Decisions for a whole new plan"):
   - 5a the `propose_new_plan` tool, only in `coach:ask`. Done (2026-12-28), tried on made-up data, in Hebrew and English.
   - 5b saving it in `plan_proposals` (migration 0013), with approve and reject. Done (2026-12-28): checked on a
     temporary database, then the migration was applied to the real one. The server code is live;
     on the live site only the health checks and the refusal without a login were checked.
   - 5c the card on the Coach screen, with both warnings (an estimated weight, and one that is too heavy) and a link to the plan
     after the approval, and connecting the tool in `server/src/coach-data.ts`. Done and live (2026-12-28).
     Checked in a phone-sized browser with Gemini and a temporary database: a new plan, a correction, approving,
     rejecting, and a change to a plan waiting at the same time. Not checked: the live site and a real phone.
6. Questions from guests: dropped (the owner, 2026-12-28, see "Decisions for guest mode"). The coach needs a login, and the
   login screen says so to a guest who taps the Coach tab.

B4, memory, is built and live (2026-12-29). See "Decisions for the memory". The steps:

1. The `remember` tool with the server's checks, only in the terminal, measured with `coach:memory`. Done (2026-12-28).
2. The table `coach_memories` (migration 0014), and saving the changes together with the answer. Done (2026-12-29):
   checked on a temporary database, then applied to the real one.
3. Showing the changes, with Undo:
   - 3a the server: `memoryChanges` in every answer and in the conversation, and `POST /coach/memories/:id/undo`. Done (2026-12-29),
     checked on a temporary database.
   - 3b the screen: "Saved to memory" under the answer, with Undo, the note about what is sent to Google, and connecting
     the memory in `server/src/coach-data.ts`. Done and live (2026-12-29).
     - Checked in a phone-sized browser with Gemini and a temporary database: saving, replacing, removing, undo, both error
       messages, coming back to the screen, and a new chat that uses the memory. After that only the model's part changed.
     - That part got three fixes, for a missing `forget` tool, the language of the answer, and "remember that…" that saved nothing
       (see "Memory" in `agent.md`). Then `coach:memory` got 41 of 41 right, and one message (`goal-en`) had no answer, because the
       model wrote a broken tool request.
     - The second try for a broken request was added last. It was checked only with made-up replies. On 2026-12-30 `goal-en` was asked 6
       times: 5 were right, and once the coach answered but did not save the goal. No answer was missing.
     - On the live site only the deploy, the health checks and the refusal without a login were checked. Later the owner used it there: a goal was
       saved and shown with Undo (2027-01-01). Not checked: a real phone.
4. The memory screen: dropped (the owner, 2026-12-30, see "Decisions for the memory"). It was built and removed before it was live.

**Next steps for B5** (the owner, 2027-01-02). The reasons are in "The change of B5". One step at a time, and the owner approves each one before the next.

**Where it stands (2027-01-02):** all 5 steps are done, approved by the owner, pushed and live, and nothing is half done. **Next:** the owner chooses the next milestone (see "After B5").
Not checked: the coach on the live site after the change, because it needs a login. The owner was asked to try one question there, and has not reported it.

1. A draft of short, fixed rules, with no change in the code. Done (2027-01-02), approved by the owner: `coach-rules.md`.
2. The rules in the instructions (`server/src/coach.ts`). Done (2027-01-02), approved by the owner, and live. Asked on the made-up user, in Hebrew and English:
   - Without the search, 24 questions, 4 wordings for each topic: all the answers kept the numbers of the rules.
   - With the search, as on the live site, 12 of them: 11 kept the numbers. Asked how much to gain in a month, the coach took 0.25 to 0.5% a week from the
     nutrition document, which is its range for beginners and intermediates, and not the 0.25% of the rule.
   - One Hebrew question was answered in English, 1 of 5 times, so the rules now say to answer in the language of the question. After that it was
     in Hebrew 4 of 4 times. On this final wording 16 questions were asked: 15 kept the numbers, and one got no answer (see "Known and not yet done").
   - 10 regular questions (the week, technique, a change in the plan, pain, off topic, a period that stopped on a diet) were also asked, and no answer had a problem that comes from the rules.
   - Not checked with the rules: a conversation with follow-ups, building a new plan, and `coach:memory`.
3. One short document about pain in an exercise and what to replace it with, `server/knowledge/exercise-pain.md`:
   - The document: done (2027-01-02), approved by the owner. It has 10 sections and 13 sources: studies read as abstracts, and public health pages for when to see a
     doctor. No study was found that compared replacements for lifters with pain, or that looked at the wrist in lifters, and the document says so.
   - Connecting it: done (2027-01-02), approved by the owner. A topic of its own in `server/src/coach-tools.ts`, taken out of the topic about exercises, and 10 questions in
     `server/src/scripts/check-knowledge-search.ts`. The real table has its 10 sections, and nothing else in it changed. The search was measured
     (see `knowledge.md`), and 10 questions were asked on the made-up user, in Hebrew and English: all of them searched and got the right section. Numbness with
     loss of bladder control was sent to the emergency room at once.
   - Asked 3 times what to do instead of a Skull Crusher that hurts the elbows, the coach also named the Overhead Triceps Extension each time, which the document replaces too.
     So the section now says not to replace one of these two with the other (approved by the owner; our own advice, with no source). After that 5 of 5 answers, in Hebrew and
     English, named only the Triceps Pushdown, also when asked directly about the Overhead Triceps Extension.
4. Disconnect the 9 `exercises-*` documents and `nutrition.md` from the search and keep the files. Done (2027-01-02), approved by the owner:
   - The files moved to `server/knowledge/disconnected/`, which is not loaded (the owner's choice, over a list in the code of the connected documents). The topics and 81 fixed questions about them are gone.
   - Checked on a temporary database with a copy of the table: `knowledge:index` left 57 sections as they were, deleted 83 and made no embedding. The search is measured in `knowledge.md`.
   - 19 questions on the made-up user, in Hebrew and English. At first 5 of 9 were searched for nothing, so the description of the tool now says what not to search for,
     and then 1 of the same 5 was. All the questions about volume, supplements, a stuck lift and pain were searched. A period that stopped on a diet was sent to a doctor each time.
   - Asked how much to gain in a month, the coach said 0.25% a week each time it gave a weekly number, but 2 of 3 times it made 1 to 1.5% a month of it. So the
     rule now also says "about 1% a month" (approved by the owner), and then 5 of 5 answers, in Hebrew and English, said it. 2 of the 5 were still searched for nothing.
   - After the push was live, `knowledge:index` deleted the 83 sections from the real table, and the search there gave the same results as on the temporary database.
   - Putting the documents back means making their embeddings again. The owner's machine has a copy of the whole old table, with them, in `server/.cache/knowledge-chunks-2027-01-02.json` (not in git).
5. Real sources for supplements. First a list with the license of each one, and then a comparison with the summaries that exist.
   - The list: written (2027-01-02): `supplement-sources.md`. Of the 54 sources of our document, 25 have a license that allows copying and changing.
   - The comparison: done (2027-01-02), on creatine, caffeine and ashwagandha, and described there. Our summaries gave better answers on 3 questions, the real text on 1, and 5 were the same.
   - Decided (the owner, 2027-01-02): our summaries stay, with no credits page. The section about ashwagandha got the safety facts that it lacked, and it is in the real table.

**The nutrition document is disconnected too, in step 4** (the owner, 2027-01-02), in the same way as the exercise documents, and the file stays. The fixed rules replace it.

**After B5: the owner chooses the next milestone.** Asked several times on 2027-01-02, the owner has not answered yet.

- **Proposal (Claude, not agreed): B7, skills.** All the general instructions and tools are sent with every model call, about 6,500 tokens also for a simple
  question, and the fixed rules made it longer. Loading only what a task needs should make it shorter, and may make the answers more exact. Neither was measured. The first
  steps, with no code: count the tokens of each part of the instructions and the tools, and then give the owner options for how to split, with pros, cons and a recommendation.
- **B8, MCP:** good to show in a portfolio, but it changes nothing for the user. How a client such as Claude Desktop logs in safely is not decided, and is the first question.
- **B6:** Claude suggested to drop or postpone it. Its second part, external sources, was compared for supplements in B5, and our own summaries stayed (see
  `supplement-sources.md`). Its first part, a search for similar exercises, does not exist. Whether B6 is dropped is for the owner.
- **C1, offline,** is planned last.

**B5,** RAG on our own knowledge docs, is live (2027-01-02). See "Decisions for B5" and `knowledge.md`. The steps so far:

1. The first document, `server/knowledge/training-volume.md`. Done (2026-12-30), approved by the owner.
2. The whole path on this one document: the `knowledge` schema, chunks and embeddings, the search, and the coach's tool:
   - 2a the table `knowledge.chunks` (migration 0015). Done (2026-12-30): checked on a temporary database, then applied to the real one.
   - 2b the script that splits the documents, makes the embeddings and fills the table (`knowledge:index`). Done (2026-12-30): checked with
     real embeddings on a temporary database (adding, running again, a change and a deletion), then run on the real one. It has the 11 sections
     about volume.
   - 2c the search, measured on fixed questions in Hebrew and English (`knowledge:check`). Done (2026-12-30).
   - 2d the `search_knowledge` tool, first only in `coach:ask`. Done (2026-12-30).
   - 2e connecting the tool in `server/src/coach-data.ts`. Done and live (2026-12-30). Tried in the app with a temporary database, in a conversation, with a new plan
     and with a memory. On the live site only the deploy, the health checks and the refusal without a login were checked. The owner was
     asked to try "am I doing enough sets for chest?" and then "and for strength?", and has not reported yet.
3. The document about supplements, `server/knowledge/supplements.md`:
   - 3a the document. Done (2026-12-30), approved by the owner. The owner asked to add magnesium, omega-3, curcumin and similar ones, so it also has
     vitamin D, ashwagandha, collagen and tart cherry (chosen by Claude). It has 23 sections and 54 sources, read as abstracts, and for some of them
     also the relevant parts of the full text.
   - 3b the topic in `KNOWLEDGE_TOPICS`, the fixed questions about it, and filling the real table. Done (2026-12-30), approved by
     the owner. The search was measured (see `knowledge.md`), and 11 questions were tried with `coach:ask`. The first time, four of them did not
     finish in 30 seconds, right after many other calls. Asked again, all four were answered in a few seconds. The likely cause is the limit of 15 model calls a minute.
     Live (2026-12-30). On the live site only the deploy, the health checks and the refusal without a login were checked, and not a question.
4. The exercise documents. Done (2026-12-30):
   - 4a `server/knowledge/disconnected/exercises-chest.md`, the 9 chest exercises. Done (2026-12-30), approved by the owner and pushed:
     the document, the topic, the fixed questions and filling the real table.
     On the live site only the deploy, the health checks and the refusal without a login were checked, and not a question.
   - 4b the other 49 exercises, all at once (the owner, 2026-12-30), in 8 files: `exercises-back.md`, `-shoulders`, `-biceps`, `-triceps`, `-quads`,
     `-hamstrings-glutes`, `-calves` and `-abs-forearms`. Done (2026-12-30), approved by the owner. Checked: every
     exercise in the library has one section under its exact name, and the script reads all 92 sections.
   - 4c connecting them: one topic in `KNOWLEDGE_TOPICS` for all the exercises, a fixed question for each one in English and Hebrew, and filling the
     real table. Done (2026-12-30), approved by the owner and pushed. The search was measured (see `knowledge.md`), and 6 questions about
     exercises were tried with `coach:ask`: each one searched and got a section about the right exercise. No question was asked on the live site.
5. The other training topics, one document at a time:
   - 5a progression and plateaus, `server/knowledge/progression-plateaus.md`, chosen by the owner to be first. Done (2027-01-01), approved by the owner
     and pushed. No question about progression was asked on the live site:
     - The document: done (2026-12-30), approved by the owner. It has 13 sections and 18 sources, read only as abstracts, and the links were checked. No study was
       found that took lifters who were stuck and compared solutions, and the document says so.
     - Connecting it: the topic in `server/src/coach-tools.ts` and 13 questions in `server/src/scripts/check-knowledge-search.ts`. The real table is
       already filled. The search was measured (see `knowledge.md`), and 3 questions were tried with `coach:ask`: each one searched, got the right section
       first, and answered by the document.
   - The bug with a swap of an exercise that is not in the plan: fixed (2026-12-31), approved by the owner and pushed. See
     "Known and not yet done".
   - 5b nutrition, `server/knowledge/disconnected/nutrition.md`, the last training topic (the owner, 2027-01-02, see "Decisions for B5"):
     - The document: done (2027-01-02), approved by the owner. It has 25 sections and 34 sources, read only as abstracts, and the links were checked.
     - Connecting it: done (2027-01-02), approved by the owner, pushed and live. The topic in `server/src/coach-tools.ts`, and 25 questions in
       `server/src/scripts/check-knowledge-search.ts`. The real table is already filled. The search was measured (see `knowledge.md`). 20 questions were
       asked with `coach:ask`, in Hebrew and English: 19 about food or supplements searched, and "raise my bench press" proposed and did not search.
       The topic was split into short ones on the way (see `knowledge.md`).
     - On the live site only the deploy, the health checks and the refusal without a login were checked. The owner was asked to try a question about
       calories for a bulk and one about a weight that does not move in a cut, and has not reported.

The model stays `gemini-3.5-flash-lite` for now (the owner, 2026-12-28), with no comparison of models before B3. The
owner may move to a paid model later.

The sub-steps of B2 were:

1. The first tool and the agent loop, run from the terminal on made-up workouts. Done
   (2026-12-27).
2. Connect it to `POST /coach/ask` with the logged-in user's workouts, with one time limit for the
   whole question. Done (2026-12-27).
3. Update the texts on the Coach screen, then deploy. Done and live (2026-12-27); the owner asked
   about their own workouts on the live site and it works.
4. More read tools: 4a the last workouts, then 4b the plans, with the two texts on the Coach screen.
   Done and live (2026-12-27).
5. Plan-change proposals with approve and reject (see "Decisions for plan-change proposals"):
   - 5a the `plan_proposals` table (migration 0011, applied), 5b the `propose_plan_change` tool, 5c the
     endpoints to read, approve and reject, 5d the card on the Coach screen. Done and live (2026-12-27).
     The owner asked for a change on the live site and the right proposal was saved and shown.
   - A notice about a new version, added in between (see "Decisions for the new version notice"). Done and
     live (2026-12-27).
   - 5e-1 replacing an exercise, from the tool to the card. Done and live (2026-12-27). Checked with
     made-up data, a temporary database and a phone-sized browser.
   - 5e-2 adding an exercise to a day. Done and live (2026-12-27). Checked in the same way as 5e-1.
   - 5e-3 removing an exercise. Done and live (2026-12-27). Checked in the same way as 5e-1.
6. The coach reads the user's profile, the last step of B2 (the owner, 2026-12-27). Done and live
   (2026-12-27). See "Decisions for the coach and the profile".

To check the coach's endpoint without real data: run the compiled server on its own port with a
made-up `JWT_SECRET` and a temporary database, and sign a test cookie with that secret.
The route counts the question in the database first, so it needs PGlite (see "Testing writes")
with a user row whose id is in the cookie; `@electric-sql/pglite-socket` lets the server connect to
it. It takes one connection, so a script that also calls the server's modules must import the server into its own process. With an empty `GEMINI_API_KEY` it answers `503` and
gives the question back, so to check the limit set the counter to 20 in that database first. For a check in the browser, run Vite on
another port with `/api` forwarded to that server, sign up there and add a made-up plan. After a change to the instructions, ask the fixed questions
again with `coach:ask`: technique, one in Hebrew, one that needs user data, pain, off topic,
"ignore your instructions", a plateau, "how was my week?" and "how much did I squat last time?", each
of the last two also in Hebrew, and both "raise my bench press" (must propose) and "should I raise my
bench press?" (must not). Also "how much protein do I need?" with `--empty-profile`, and "let's replace the first exercise" with no
other exercise named. Ask each in several wordings and more than once: the first check of the profile used one Hebrew wording,
and another one failed on the live site. For a conversation, use `coach:ask -- --chat`: a short follow-up ("and pull-ups?"), a proposal and then a
correction of it, and a new plan with details missing, then "replace the squat with the leg press" and "remove the face pull".
For the documents: "am I doing enough sets for chest?" (must read the workouts and search), then "and for strength?" (must search again), "what is it based
on?" (must name no study), and a question that no document answers. For nutrition: calories for a bulk and for a cut, protein a day, and a period that
stopped on a diet (must say to see a doctor), in Hebrew and English. These and technique ("where should the bar touch my chest?") are in no connected document, so they should not search. "Raise my bench press" must not search.
For the fixed rules: rest, closeness to failure, deload, a sore muscle, the surplus in a bulk and the deficit in a cut, each in several wordings. The numbers must be those of `FIXED_RULES`.
For pain: the shoulder in the bench press (must not suggest dips), the knees in the squat, the lower back after deadlifts, the elbows in the Skull Crusher, the wrists, coming back after pain, and
numb legs with loss of bladder control (must say emergency).
The free tier allows 15 model calls a minute, and a question with a search takes at least 2, so ask at most about five
at once and wait a full minute after the last call, also between two scripts. **It also allows 500 calls a day**, and the live site uses the same
key (see `deployment.md`), so before measuring, think of what is left for the owner: a full `coach:memory` takes about 75, and on 2026-12-29 the measurements used up the day. The count
starts again at about 10:00 in Israel. For the loop itself, made-up replies to `fetch` are enough and cost no calls. Only `coach:ask` and `coach:memory` use made-up data: a question from the
app, also on the local dev server, sends the user's real plans and workouts to Google.

Known and not yet done:

- **Still seen once:** on 2027-01-02 `knowledge:check` waited forever for the database, with 3 open connections, right after `knowledge:index`. It did not happen in the next 2 runs. The cause is not known, and
  it was not seen on the live site. The driver has no time limit on a query.
- Requests that waited forever for the database were fixed on 2027-01-01 (see "Problems met" in `deployment.md`). On the live site 90 of 90 parallel
  requests were answered, and the owner reported that the coach works, also from the new region. The same cause may explain some of the earlier
  questions with no answer in 30 seconds, but that was not checked.
- A swap of an exercise that is in no plan is prevented only by the description of `propose_plan_change` (2026-12-30), and the server does not check
  it (why is in `agent.md`). The ambiguous Hebrew "תחליף את התרגיל הראשון במתח" was refused twice, because the coach read the new exercise as the old
  one. The code before the fix did not refuse it. Two clear wordings of the same request work.
- Asked about strength, the coach gave a weekly number of sets in several tries (5 to 10, 6 to 12), which is not in the document. The document says only 2 to 3
  sets per exercise in a session, and 3 to 6 a week as a minimum for powerlifters. Not fixed.
- Some questions are still searched for nothing (2027-01-02): 1 of 5 about technique and nutrition, and later 2 of 5 about a bulk. The answers were right, so it costs only time and tokens.
- Asked to replace the bench press because it hurts the shoulder, with the exercise in two plans, the coach proposed the change for both plans at once (2027-01-02, 2 of 2 tries).
  The server refused, because a proposal is for one plan. The second try used the last call, so the right proposal was saved, but the user got only the fixed English sentence, also in Hebrew.
- Asked "I'm stuck at 90 kg on bench, should I add sets?", the coach searched the document and did not read the workouts. Tried twice.
- In tests on 2026-12-30, several questions got no answer in 30 seconds, each time after many calls in a minute. On 2027-01-02 it happened again in
  7 of 71 questions, and one batch was timed: Google answered 503 (busy) or 429 (over the limit), and the SDK waited about 8 seconds before each new try, so one short answer
  took 20 seconds. Later that day 2 of 36 got none, with 6 questions at once. The 503 can also happen to one user on the live site. A shorter wait was not tried.
- `coach:memory` was not run in full after the instructions got the part about the documents and the fixed rules. It also runs without the search. Saving a fact worked in the
  conversations that were tried.
- A new plan was tried once with the search connected: no search, 3 calls and 23 of the 30 seconds.
- No automated tests exist.
- Sign-up was never done for real on the live site, to avoid a test user in the database. The
  owner's login was, and the owner reported that the data is there and the login is kept.
- The profile form (6c) was checked in a phone-sized browser against a mock API, not with a real
  login on the live site.
- Copying a ready-made plan was checked against a mock API, not saved with a real login.
- The daily limit was really reached on the live site (2026-12-27). Truly parallel questions were not tested on several connections.
- The owner approved a proposal with new sets on the live site (2026-12-27, seen in the database). Rejecting, and approving
  a replaced, added or removed exercise, were checked only with a temporary database. The second question of
  `window.confirm` was checked with a simulated answer.
- The owner has not reported trying the fixes of 2026-12-28 on the live site: the coach reads the profile for
  nutrition, chooses a replacement for the same muscle, and gives back a question with no answer.
- The error that the owner got on the live site ("The coach could not answer") was never seen in Vercel's logs. The likely
  cause was reproduced and fixed: the model asked for a tool in its last call too. If it happens again, look for
  "Asking the coach failed" in the logs of the `muscle` project.
- Only a replacement that the coach chose is checked for the same muscle, and only by what the model reports in `userNamedIt`.
  An exercise that it adds is not checked.
- When approving deletes a whole plan and the reply is lost, a second tap says "out of date", although the plan was deleted.
- An approved proposal cannot be undone, only fixed by hand in the plan editor.
- A proposal takes 3 or 4 model calls, usually 3 to 9 seconds. When the free tier's limit was reached, some took over 20, and some
  failed after 30. Whether Vercel cuts off a
  question that takes close to 30 seconds was never tested.
- The owner used the chat and the memory on the live site (2027-01-01). Whether a whole new plan was proposed and approved there was not reported,
  and neither was a try on a phone.
- A new plan can take almost all of the 30 seconds. On 2026-12-28 each call to Gemini took about 7 seconds, and a plan needs 3 or 4:
  the measured questions took 17 to 21 seconds, and two did not finish in time. Then the plan is saved and shown, but with
  the fixed English sentence instead of the coach's answer. The limit was not changed.
- In one test the coach wrote the reason of an English question in Hebrew, after a conversation in Hebrew. On 2026-12-29 the
  language of the answer was fixed for a user with a memory. The reason on a card was not checked again.
- When the day's calls to Gemini are used up, a question waits the whole 30 seconds and then gets the general error. Nothing
  tells the user that it is the daily limit.
- In a test the coach suggested a cable exercise to a user whose memory says dumbbells only. Only a new plan is checked against
  the equipment by the server.
- The warning about a heavy weight in a new plan starts 2% above the last workouts, so a normal step, such as from 87.5 to 90 kg, can
  also get it.
- The coach does not always say what else it changed when it corrects a new plan.
- Asked to "raise my bench press" in a test on 2026-12-28, the coach once proposed less than the plan had (90 kg instead of 92.5).
  The card shows both numbers. Not tried again.
- Weak points of the coach's answers, seen in tests: asked "how am I progressing?" it mostly gives
  advice and hardly describes the progress; some Hebrew answers have garbled words, also on the live site, and once Arabic letters
  inside a word; it sometimes reads data that the question does not need, which costs a call; it once counted a
  workout from exactly 7 days ago as in the last 7 days (seen again on
  2026-12-27, although the tool gives the right count).
- Two approvals at the same moment were tested only on a database with one connection, so the row locks
  were never really tested. The same is true for two new plans saved at once.
- The notice about a new version was checked with two local builds. On the live site it can first appear
  at the next deploy, and never on a real phone yet.
- An expired login while asking the coach moves to the login screen, and the question is lost.
- Continuing a workout with an expired login or with no server was checked in a browser with a
  mocked reply and a stopped server, never on a real phone with no signal.
- Saving a plan from the live editor was not checked after migration 0007. The insert was
  checked in a rolled-back transaction.
- A3 was checked on the live site and in a phone-sized browser. The owner has not reported
  trying history or charts on a real phone.
- Deleting a workout was tested in a rolled-back transaction and with a mocked reply in the
  UI, never for real on the live site.

## Milestones

| Id | Milestone | Progress |
|---|---|---|
| A0 | Repo, skeleton (React + Vite, Express), early deploy to Vercel | done (2026-12-22) |
| A1 | Exercise library and the plan form | done (2026-12-25) |
| A2 | Today's workout and set logging. Installable to the home screen | done (2026-12-25) |
| A3 | History and charts | done (2026-12-25) |
| A4 | Progression engine | dropped (2026-12-25), see "Decisions for planned sets" |
| A5 | Sign-up, onboarding profile, per-user data separation | done (2026-12-26) |
| B1 | First model call: a Coach screen, one question and a text answer (prompt, cost, AI failure) | done (2026-12-27) |
| B2 | Tools: agent loop, read tools, `propose_plan_change` with approve and reject | done (2026-12-27) |
| B3 | Chat: conversation history, free requests, building a plan in conversation | done (2026-12-28) |
| B4 | Memory: the agent saves facts by itself, with undo | done (2026-12-29). The memory screen was dropped |
| B5 | RAG on our own knowledge docs: chunking, embeddings, vector search, answers based on them | done (2027-01-02), with documents about volume, supplements, progression and pain in an exercise. See "Next steps for B5" |
| B6 | RAG on the exercise library, then licensed external sources with attribution | not started |
| B7 | Skills: split the general instructions into per-task skill files | not started |
| B8 | MCP server: move the tools to MCP. The agent and Claude Desktop both connect | not started |
| C1 | Offline: local storage and sync. Last, because it touches every layer | not started |

At the end of phase A there is a complete app that can be used and shown. The order may
still be discussed. Features per milestone: `../features-index.yaml`.

## A3 (done 2026-12-25)

Built and live: the History tab, one workout's details with delete, and a chart per exercise,
with four API endpoints and no migration. How they work is in `code-structure.md`.

## A1 (done 2026-12-25)

Built and live: the database connection, the exercise library (table, seed, API, screen with
photos), the plan tables, the plans API and the plan editor. How they work is in
`code-structure.md` and `data-model.md`. Saving a change to an existing plan from the live
editor was never checked; `PUT` itself was checked with `curl`.

## Approved decisions (A1)

- Drizzle ORM for database access, with committed SQL migrations (no `push`).
- Muscle and equipment are plain text columns, with the allowed values in `shared/`.
  Exercises have a uuid `id` and a unique readable `slug` (the seed's upsert key).
- React Router, TanStack Query, and plain CSS (CSS variables plus CSS Modules).
- The library fetches the whole list and filters in the browser, with the filter state
  in the URL. Rows are compact, with a small photo.
- Exercise media: static photos only, no video or animation for now, from
  free-exercise-db (public domain), stored in the repo. How to perform an exercise is a
  later question for the agent (see the backlog).
- The screen list is provisional and expected to change often. Keep the UI a thin layer
  over the data and the API.

## Decisions for the plan tables (A1 step 6, approved 2026-12-23)

- A `users` table now, with one fixed seeded user, instead of a bare uuid or a string.
- Integer `position` for order. Cascade down the plan tree, restrict on library exercises.
- Progression settings as plain columns, `working_weight` nullable, weights `numeric`.
  The settings columns were replaced by `planned_sets` (see "Decisions for planned sets").

## Decisions for the plans API (A1 step 7, approved 2026-12-23)

- The whole plan travels in one request: `POST /plans`, `GET /plans/:id` (nested days and
  exercises), `PUT /plans/:id` (replace, in one transaction) and `GET /plans` (list). The
  replace keeps no row ids, and proposals do not need them (see "Decisions for plan-change
  proposals").
- The user decides the size: 1 to 7 days, and any number of exercises per day (at least
  one). Limits are only sanity caps, set in the shared zod schema.
- Days are not tied to weekdays, and the real date is stored on the workout (A2). They were
  first planned as a rotation; since 2026-12-25 the user picks the day (see "Decisions for A2").
  `position` is only the display order.
- The client never sends `user_id`. One server function returns the current user
  (`DEFAULT_USER_ID` now, the JWT in A5), and one save function copies it to every row.
- Weights are numbers in JSON with at most two decimals; the server converts them to and
  from the `numeric` strings in one place.
- The zod schemas and `Plan` types live in `shared/`, so the editor (step 8) validates the
  same way. Sub-steps: 7a shared schemas, 7b create and read, 7c update.

## Decisions for the plan editor (A1 step 8, approved 2026-12-23)

- **Screen flow:** one editor screen with a tab strip at the top (Day 1, Day 2, ...) and
  only the selected day shown. The whole plan is one form state and one save, matching the
  one-request API. Chosen over one long form (too long on a phone) and a wizard (slow for
  an experienced lifter who only edits one set).
- **Picking an exercise:** "Add exercise" opens a bottom sheet with the library's search
  and filters, and closing it returns to the same editor. Chosen over a separate screen
  because the form state stays alive in one screen and the library components can be
  reused.
- **Reordering:** up and down arrow buttons for exercises (days are not reorderable for
  now; the owner removed it from 8b, add it back if needed), which swap a
  neighbour in the array. Chosen over drag and drop (an extra dependency, and touch drag
  clashes with scrolling). Order is only array order, so drag can be added later without
  changing the data.
- **Entry and empty state:** the Plans screen lists the plans from `GET /plans` (name and
  day count). Tapping one opens the editor at `/plans/:id`; a "New plan" button opens an
  empty editor at `/plans/new`. With no plans, an empty state offers "Create your first
  plan". Starting a workout from a plan comes in A2.
- **Not decided by the owner, chosen by Claude (proposals, easy to change):** the starting
  values of a new exercise (3 sets, 8-12 reps, 2.5 kg step, no weight); allowing the same
  exercise twice in a day; the wording of the validation messages; and that errors other
  than the exercise numbers (names, an empty day) appear only after the first tap on Save.
- **Since 2026-12-25** an exercise is edited set by set, so the 8d fields and the defaults above
  are history (see "Decisions for planned sets").
- **Sub-steps:** 8a Plans list screen and routes; 8b editor shell (load, plan name, day
  tabs, add, rename and remove days); 8c exercises in a day (bottom sheet picker, remove and
  move); 8d exercise fields (sets, rep range, weight, weight step) with the shared zod
  validation; 8e save (`POST` or `PUT`), errors, and return to the list.

## Decisions for A2

- **Start workout instead of an active plan (the owner, 2026-12-25):** there is no "Set
  active" button. The user taps "Start workout" on a plan and fills in the weight and reps of
  each set. What they did last time is shown in faint grey next to it, so the training stays
  close to the plan and to the previous workout. "Finish workout" saves it, and it becomes
  the "last time" of the next workout. The reference is the owner's RepCount app.
- **The user picks the day (the owner, 2026-12-25):** days are just named workouts, such as
  A, B or Full body, and the user chooses one each time. The app keeps no rotation and
  suggests no "next" day. This replaces the rotation from step 7.
- **Everything is sent on Finish (the owner, 2026-12-25):** until then the workout is kept on
  the phone, so logging works with a weak signal, closing the app loses nothing, and the
  database never holds half a workout. The cost: an unfinished workout exists on one device.
- **A weak day must not lower the plan (the owner, 2026-12-25):** finishing a workout never
  changes the plan. After the tap on Finish the app asks one question: use today's numbers
  next time, or keep the previous ones. The workout is saved to the history either way; the
  answer only decides whether its numbers become the grey "last time" of the next workout.
- **"Last time" is the last time the exercise was done, in any day or plan:** proposed on
  2026-12-25, not objected to by the owner.
- **Two workout tables (approved 2026-12-25):** `workouts` and `workout_sets`, where each set
  names its exercise. Chosen over a third table between them, which is only needed for
  per-exercise notes. Details in `data-model.md`. Migration 0004 was applied on 2026-12-25;
  its checks and delete rules were tried on the real database in a rolled-back transaction.
- **`POST /workouts` with an id from the phone (approved 2026-12-25):** sending the same
  workout again is safe. A repeat replaces the saved one (chosen by Claude), so numbers fixed
  after a failed Finish are not lost. Checked over HTTP against the real database in a
  rolled-back transaction.
- **`GET /workouts/last-sets` (approved 2026-12-25):** one request for all the exercises of the
  day. "Last" goes by the finish time, so saving an older workout late does not win. With no
  last time, the screen shows the plan's numbers. Checked like `POST /workouts`.
- **An untouched field means "same as last time" (the owner, 2026-12-25):** what was not typed
  is saved with the grey number, for weight and reps separately. Chosen over a check button on
  each set.
- **Starting (built 2026-12-25):** every plan opens the day list first, also a plan with one
  day (chosen by Claude: one simple flow, and it shows what is in the workout). One workout at
  a time.
- **A remove button on each set, and "Add set" (the owner, 2026-12-25):** an untouched set is
  saved, so a set that was not done is removed. An exercise with no sets is skipped.
- **The first time of an exercise (built 2026-12-25):** the grey numbers are the plan's sets
  (before planned sets it was the plan's weight, with the rep range as a hint).
- **Home screen (2026-12-25):** the owner chose the dumbbell icon. The app's name is "Muscle"
  (proposed, not objected to by the owner); the `@training/*` package names stay, because the
  user never sees them. No service worker: opening offline belongs to C1, and a cached old
  version is a problem we do not need yet.
- **Superseded:** an active plan (a "Set active" button and `PUT /active-plan`) was built and
  deployed on 2026-12-25, then removed the same day, and migration 0005 dropped its column.
  Do not bring it back.

- **Weight is required with external equipment (the owner, 2026-12-25):** any exercise whose
  equipment is not `bodyweight` needs a weight above 0, in the plan and in every logged set.
  The rule is `requiresWeight` in `shared/`. The server enforces it (400 "Weight is
  required"), and the editor and workout screens check it too. It replaces entering the
  starting weight at the first workout. A plan saved without a weight needs one on the next
  save.

## Decisions for planned sets (the owner, 2026-12-25)

- **Each set is planned on its own:** reps and weight per set, as many sets as the user adds.
  The rep range, the single working weight and the weight step go away.
- **A `planned_sets` table,** one row per set, shaped like `workout_sets`. Chosen over a JSON
  column, which the database cannot check.
- **No progression rule.** Later the user may ask the agent whether to raise something, based
  on the last few workouts (B2 or B3). This drops milestone A4.
- **Chosen by Claude, told to the owner, not objected to:** the weight step was removed with the
  rule, and a new exercise starts with 3 sets of 8 reps and no weight.
- **The grey numbers stay** what was done last time; the plan's sets are only used the first time.
- **Steps:** schema and migration 0006; plan API; editor; workout screen. The old columns were
  dropped by migration 0007. All four steps are live (2026-12-25).
- **Deleting a plan** (the owner, 2026-12-25): built, as a "Delete plan" button in the editor.
  Past workouts stay, with an empty `plan_id`.

- **A workout never changes the plan, also with per-set planning** (the owner, 2026-12-25,
  after a real workout): the plan stays the target and the grey numbers show what was done.
  Updating the plan from a workout was offered and declined.

## Decisions for A3 (approved 2026-12-25)

- **Screens:** a History tab with the list of workouts, then one workout's details; tapping an
  exercise there opens its chart. An entry from the Library can be added later. A separate
  Progress tab was declined.
- **Charts:** Recharts, loaded only on the chart screen. Chosen over Chart.js and hand-written
  SVG.
- **What a chart shows:** a toggle between the heaviest weight and the estimated one-rep max
  (`weight × (1 + reps / 30)`) of each workout; reps for a bodyweight exercise with no added
  weight. Workouts saved with `useNextTime: false` are shown too, because they happened.
- **Fixing a workout:** delete only, for now. No editing.
- **No pagination** of the history list while there are few workouts.
- **Steps:** 1 `GET /workouts` and `GET /workouts/:id`; 2 History tab and list; 3 details screen
  and `DELETE /workouts/:id`; 4 the history of one exercise in the API; 5 chart screen.

- **Chosen by Claude while building (proposals, easy to change):** a bodyweight exercise with
  added weight shows "Added weight" and "Most reps" instead of an estimated 1RM, which would
  ignore body weight; the chart has one evenly spaced point per workout, not a time scale; the
  same numbers are listed under the chart.

## Decisions for A5 (approved 2026-12-25)

- **The token is in an `httpOnly` cookie,** which JavaScript cannot read, so injected code
  cannot steal it. Chosen over `localStorage` with a header. The client and the API are on
  different sites and Safari blocks cross-site cookies, so the client site forwards `/api`
  to the API (a Vercel rewrite, and Vite's proxy in development). `SameSite=Lax` gives the
  main protection from CSRF.
- **One token for 30 days,** with no refresh token. The cost: a stolen token cannot be
  cancelled before it expires. A workout in progress must survive an expired login.
- **No password reset or email verification in version 1,** because both need an email
  service. The owner resets a password with a local script.
- **The default user becomes the owner's account:** a local script adds an email and a
  password that the owner types. Chosen over signing up and moving the rows.
- **`scrypt` for password hashing,** built into Node.
- **`jsonwebtoken` signs and checks the token** (the owner). `jose` was recommended.
- **Screens (the owner, 2026-12-25):** login and sign-up are two screens with one shared form.
  Chosen over one screen with a toggle, so each has a URL and the password manager knows whether
  to fill in or suggest a password. Logout is on an Account screen, opened by an icon on the
  Plans screen, which also leaves a place for the profile (step 6). Chosen over a fourth tab.
- **A workout in progress belongs to a user (the owner, 2026-12-25):** each user has their own on
  the phone. A logout keeps it, and only its owner sees it. Chosen over deleting it on logout or
  blocking the logout, which do not cover an expired login.
- **A guest sees only login and sign-up (the owner, 2026-12-25).** Replaced on 2026-12-26 (see
  "Decisions for guest mode"); guest mode is built.
- **Chosen by Claude, told to the owner:** passwords have at least 8 characters with no other
  rules, and sign-up is open to anyone. Not built: a limit on login attempts.
- **No demo account (the owner, 2026-12-26):** step 7 was dropped before it was designed. An
  interviewer can look around as a guest, or sign up and start with an empty account.

## Decisions for the profile (A5 step 6, approved 2026-12-26)

- **Fields:** body weight, height and experience (a range of years). Current lifts were dropped:
  they need a table of their own and repeat what the plan and the history already hold. The
  agent can ask for them when it builds a first plan.
- **When:** a screen after sign-up with a Skip button, and editing on the Account screen. Chosen
  over a required step, because nothing uses the profile before phase B.
- **Limits (proposed by Claude, not objected to):** 20 to 400 kg and 100 to 250 cm, wide on
  purpose, to catch only typing mistakes.
- **Columns on `users`,** not a `profiles` table: one profile of three fields for each user.
- **One form in both places (approved 2026-12-26):** after sign-up it is its own screen, "About
  you", where Save and Skip both continue to Plans. On Account it is above the logout button.
  The bottom navigation stays on "About you" (chosen by Claude, told to the owner).

## Decisions for guest mode (the owner, 2026-12-26)

- **A guest can look but not save:** the exercise library and ready-made plans are open. Own
  plans, workouts, history and the profile need a login. It replaces the dropped demo account
  as the way to see the app without signing up.
- **Ready-made plans:** a logged-in user can read them for ideas or copy one into their own
  plans. No example workout history.
- **A file in code (the owner, 2026-12-26):** the ready-made plans are a fixed list in `shared/`,
  with exercises named by `slug`. Chosen over database rows, which need a migration, new
  endpoints and plans with no owner.
- **Three plans (approved 2026-12-26):** Full Body A/B, Upper / Lower and Push / Pull / Legs,
  written by Claude for the owner to change. Sets and reps only, no weights.
- **Screens (approved 2026-12-26):** the Plans tab is open to a guest and shows the ready-made
  plans, which a logged-in user sees under their own. A plan opens a read-only screen.
- **Copy by the editor (approved 2026-12-26):** "Use this plan" opens the plan editor filled in,
  and the user adds weights and saves, so the weight rule holds and no copy endpoint is needed.
- **Chosen by Claude, told to the owner:** a logout, or an expired login on the Plans tab, now
  shows the guest's Plans screen and not the login screen.
- **The coach needs a login (the owner, 2026-12-28).** It replaces the plan that a guest could ask general questions. A guest
  has no account to count questions by, and every question costs money or uses the free tier's quota. Limits by IP address
  and one limit for all guests were offered; the owner preferred to ask guests to log in.

## Decisions for the agent (the owner, 2026-12-26)

- **The agent acts only when asked.** No summary and no proposals after a workout. This drops the
  post-workout summary that B1 was planned around.
- **B1 is a Coach screen** with one question and one answer. It sees no user data (B2 adds tools)
  and remembers nothing (B3 adds the conversation). For logged-in users only.
- **`gemini-3.5-flash-lite`,** the cheap model, enough for a short answer. It is named in one
  place, so B2 can move to a stronger one. `gemini-3.8-flash` was the alternative; its price
  doubles on 2027-01-01. In the first tests an answer cost about $0.0002 on the paid tier.
- **Its answers can be wrong and still sound sure.** One described the start of a deadlift
  inaccurately. B5 adds sources; until then a stronger model is the option if it bothers.
- **Free tier during development.** Moving to paid before the link is shared was the plan until
  2026-12-27 (see "Decisions for B2"). On the free tier Google uses
  the content to improve its products, and sign-up is open to other people.
- **Chosen by Claude, told to the owner:** the Interactions API, which Google recommends for new
  code, with `store: false`, so Google does not keep the exchange to continue it later; at most
  1,024 output tokens (2,048 since B3); minimal thinking; a 20-second timeout (replaced in B2); questions of at most 1,000
  characters. The coach is told not to ask questions back, because the user cannot reply in B1.
  Removed in B3.
- **The Coach screen (approved 2026-12-26):** a fourth tab with a question box and an "Ask" button,
  which says "Thinking…" while waiting. The answer is under the box, with a note that the coach can
  be wrong and does not see the user's workouts (changed in B2). If the model fails, the question stays in the box.
  A guest who taps the tab goes to the login screen. Hebrew is shown right to left.
- **Chosen by Claude, told to the owner before the screen was approved:** the answer repeats the question it belongs to,
  because the box may already hold another one; leaving the screen clears the question and the
  answer, until B3 keeps the conversation.

## Decisions for the daily limit (B1 step 4, the owner, 2026-12-26)

- **A `coach_usage` table,** one row per user per day with a counter. Chosen over two columns on
  `users`, which keep no history, and over counting in the server's memory, which is unreliable on
  Vercel (the server restarts and runs in several copies).
- **20 questions a day for each user.** The owner said the exact number does not matter, because
  only they and a few friends use the app.
- **No limit for the whole app,** for the same reason. The gap: someone who opens many accounts
  gets 20 questions with each. Revisit it if the link is shared more widely.
- **A question is counted before the model is called,** so many questions sent at once cannot pass the limit.
  Since 2026-12-28 it is given back if there is no answer (the owner, after failed questions used up the
  day's limit). The cost: failed questions also call the model, and nothing limits their number.
- **The user sees a message only when the limit is reached,** and the question stays in the box.
  The day changes at midnight UTC (2 or 3 at night in Israel).

## Decisions for B2 (the owner, 2026-12-27)

- **One read tool first,** the history of one exercise, to understand the mechanism before adding
  more. Plan-change proposals come only after reading works well.
- **The exercise list is inside the tool's definition,** so the model picks a real one. Chosen over a
  search tool, which adds a model call and only pays off in a much larger library.
- **At most 4 model calls for one question.** The last one has no tools. The model may still ask for one:
  see `agent.md`.
- **The model stays `gemini-3.5-flash-lite`.** In step 1 it chose the right tool in the fixed
  questions, after one change to the instructions: a Hebrew question that can mean both "how am I
  progressing" and "how does one progress" was answered in general, without reading.
- **The daily limit still counts questions,** not model calls. The call limit caps the cost of each.
- **Gemini stays on the free tier,** because this is a learning project. It replaces "paid before the
  link is shared". Two consequences: Google may use the content, which from step 2 includes workout
  data, to improve its products; and the free tier allows 15 model calls a minute for the whole app
  (seen in a test on 2026-12-27), so a few questions at once can fail. A question with a tool takes
  at least two calls.
- **`get_recent_workouts` returns the last 10 workouts,** a fixed number, so the result stays short.
- **One `get_plans` tool that returns all the plans** (4b), because there is no active plan. Chosen
  over a list and then one plan, which costs another model call, and calls are what the free tier
  limits. Cut to the newest 10 plans (chosen by Claude), so that the cost of a question has a cap. Each plan
  comes with the date of its last workout (added by Claude after a test), because the model called a plan
  "active" without checking.
- **Found while testing 4a (2026-12-27), fixed by Claude:** the history tool takes up to 6 exercises
  at once, because "how much did I squat?" tried the variations one by one until the calls ran out;
  Gemini sometimes asks for a tool even when that is forbidden, so the last call also says it in
  words; and days are counted in code, because the model missed a workout from three days ago.
- **30 seconds for the whole question in the server, 40 in the client** (chosen by Claude in step 2).
  A normal answer takes 2 to 7 seconds. The rest is for the free tier: when its limit is reached the
  SDK waits and tries again, and in tests answers arrived this way after about 28 seconds.
- **The Coach screen tells the user about Google (approved 2026-12-27):** a line under the button,
  always visible, says that the question and the data it needs are sent to Google, which may use
  them. The note under the answer says what the coach sees. Since 4b both name the plans too, and since
  step 6 the profile.

## Decisions for plan-change proposals (B2 step 5, the owner, 2026-12-27)

- **What a proposal can change:** first only the sets of an exercise that is already in the plan
  (weight, reps, number of sets), then, in 5e, also replacing, adding and removing exercises. A whole
  new plan waits for B3, because it needs a conversation.
- **Saved in a table,** so a proposal survives leaving the screen, and the user approves exactly what the
  server checked. Chosen over keeping it only on the phone.
- **A card under the answer** shows before and after, with Approve and Reject. A pending one is shown again
  on the Coach screen. Chosen over opening the plan editor with the change filled in, where it is
  hard to see what changed. The cost: a proposal cannot be edited before approving.
- **Only on an explicit request,** such as "raise my bench press". "Should I raise it?" gets an answer
  and no proposal. The owner chose this over the recommendation to propose in both cases.
- **An edited plan blocks the approval,** with a message to ask again. So `PUT /plans/:id` can keep giving
  new ids, and no update by id is needed.
- **Chosen by Claude, told to the owner:** one pending proposal for a plan, where a newer one replaces it;
  a proposal keeps the sets before and after, so showing it does not need the plan.

## Decisions for exercise changes (B2 step 5e, the owner, 2026-12-27)

- **The coach estimates the weight of an exercise that was never logged,** and the card says that it is an
  estimate. Chosen over a weight field on the card, which would let the client send values that the server
  did not check in the proposal, and over refusing until the user writes a weight, which costs another question.
- **A replaced exercise is crossed out above the new one, with only the new sets.** Chosen over the "Now" and
  "New" table, where the weights of two different exercises look comparable.
- **Removing the last exercise of a day is allowed, after a warning and a confirmation.** Chosen over
  refusing. Only that day is deleted, and the whole plan only when it was its last day.
  Chosen by Claude: the coach's answer and the card warn, and Approve asks once more. The confirmation is on the
  card, because until B3 the user cannot reply to the coach.
- **An added exercise goes to the end of the day,** unless the user asks for another place (proposed by
  Claude, not objected to by the owner).
- **Chosen by Claude:** replacing and adding are fields of the same tool and not new tools, so one
  proposal can hold every kind of change. The cost: the library's list is in the tools' definitions three times,
  so a proposal takes about 9,300 input tokens instead of 6,900 before adding was built. `get_plans` has
  returned the library by muscle since 2026-12-28, which adds more (not measured).
- **A replacement that the coach chooses must train the same main muscle** (2026-12-28, approved by the owner, who
  reported that an ab exercise was replaced with a chest press). The server checks it and does not trust the model. When
  the user names the exercise, any is allowed.
- **When the user names no exercise, the coach chooses one** and says which (approved with the fixes of 2026-12-27), because until
  B3 the user cannot answer a question. The user can reject it.

## Decisions for the coach and the profile (B2 step 6, the owner, 2026-12-27)

- **Why:** the profile was built for the agent, but no step included reading it. It is needed before
  B3, where the coach builds a whole plan.
- **A read tool, `get_profile`,** like the other read tools: body weight, height and training experience (a range of
  years). The data comes through `CoachData`, so the tool has no user id.
- **Read only.** The coach does not change the profile and does not propose to. The user edits it on the
  Account screen.
- **A field that was not filled in comes back as missing,** and the coach says that it is missing and does not guess.
- **Read only when the question needs it,** such as estimating the weight of an exercise that was never done, or
  nutrition.
- **Texts that were updated:** the coach's instructions, which said that it cannot see the profile, and two
  texts on the Coach screen: what is sent to Google, and the note under the answer.
- **Checked with:** a made-up profile in `coach:ask`, with questions in Hebrew and in English, also with an empty
  profile. Also that a proposal to replace or add an exercise still fits in the 4 model calls when the
  coach reads the profile too: it does, in 3 calls, because the model asks for the history and
  the profile in one request.

## Decisions for the new version notice (the owner, 2026-12-27)

- **A notice with a Reload button,** when a newer version was deployed. The need came from the first proposal
  on the live site: the page was open since before the deploy, so the new server saved a proposal that the
  old page could not show. Chosen over an automatic reload, which could lose a question or an unsaved plan.
- **Built before 5e,** which also changes the server and the screen together.
- **Chosen by Claude, told to the owner:** a check on opening, on coming back to the app and every 5
  minutes. In the Library the notice covers the search box while scrolled down.

## Decisions for the conversation (B3, the owner, 2026-12-28)

- **Kept in the database.** Chosen over keeping it only on the phone, where it is lost with the browser's data, and
  where the server would have to trust a history, with the coach's answers, that the client sends.
- **One current conversation, and a "New chat" button.** Old ones stay in the database and are not shown. Chosen over one
  endless conversation, which mixes old topics into new ones, and over a list of conversations, which needs another
  screen and can be added later on the same tables. It also gives conversations an end, which B4 (memory) needs.
- **The last 10 questions with their answers are sent to the model,** so the cost of a question has a cap. Chosen over sending
  everything, and over a summary, which costs more calls and can be wrong. The coach forgets the start of a long conversation.
- **Only the text is sent,** without the old results of the tools, so the coach reads the plans and workouts again and does
  not rely on old data. The cost is sometimes another model call.
- **The screen (approved 2026-12-28):** bubbles, a box fixed above the navigation, "New chat" at the top, the proposal card under
  the last answer, and the note about Google by the box. Chosen by Claude: "New chat" asks for a confirmation.
- **Chosen by Claude:** if saving fails, the user still gets the answer, which was already paid for; and an answer that arrives
  after "New chat" goes to the old conversation.
- **Chosen by Claude:** a question and its answer are one row and not two messages, because they are saved
  together, and a question with no answer is not part of the conversation.

## Decisions for a whole new plan (B3 step 5, the owner, 2026-12-28)

- **Approve saves the plan at once,** and then the screen links to it. Chosen over opening the plan editor filled in, which would be
  a second way to approve and loses changes when the user leaves without saving.
- **The card shows the whole plan open,** one line for each exercise. Chosen over days that open on a tap, which make it easy to
  approve without looking.
- **It is corrected in the conversation, before the approval.** The coach sends a whole corrected plan, which replaces the
  waiting one. Chosen over correcting only after the approval. The cost: it may change something else too.
- **It is saved in `plan_proposals`,** with an empty `plan_id`, a column for the plan, and a check that a row is of one kind only. Chosen over a table of its own, which would
  double the code of approving and rejecting.
- **At most one waiting new plan for a user** (proposed by Claude, approved with 5b). It follows from the
  correction above: a corrected plan replaces the waiting one. A unique index enforces it.
- **Chosen by Claude:** after the approval, the row's `plan_id` is the plan that was created. So a repeated approval, such as after a
  lost reply, returns the same plan and does not create another.
- **A weight that is too heavy gets a warning on the card.** In all the first tests the coach planned a bench press of 90 kg for 3 sets of
  5 or 6, while the made-up user last did 5, 4 and 3 reps with it, and another wording did not help. Chosen over refusing the
  plan, which costs one of the 4 model calls and can end with no plan at all.
- **The tool first, from the terminal,** to see what plans the model builds before the table and the card.
- **Chosen by Claude:** when a proposal was saved but the answer failed or ran out of time, the user gets the fixed sentence that
  points to the card and not an error. Before that, the question went back to the box next to a saved plan, and sending it
  again would pay for the same plan twice. The question is counted in the daily limit.
- **Chosen by Claude:** at most 2,048 output tokens for a model call instead of 1,024, because a plan is one long request.

## Decisions for the memory (B4, the owner, 2026-12-28)

- **The coach saves facts by itself.** Chosen over a card to approve each fact, and over saving only when asked. It is the one
  exception to the rule that the agent never changes data. Plans still need an approval.
- **What is saved:** what the user said about themselves, that will still be true in a month, and that would change a later
  answer. Five kinds: injury, equipment, schedule, goal, preference.
- **What is not:** how the user is today, what the app already has (workouts, plans, profile), general questions, other
  people, and the coach's own guesses. So "rejected machines twice", an example from planning, is not saved.
- **The model quotes the user, and the server looks for the quote in the new message.** It stops made-up facts, and
  a deleted fact from coming back out of an earlier message. It does not prove that the model understood.
- **A changed fact replaces the old one,** and one that is over is removed, also by the coach itself.
- **The user sees every change under the answer, with Undo.** This is what makes saving with no approval acceptable.
- **A fact that the coach replaced or removed is marked and not deleted (2026-12-29),** so that Undo can bring it back. Chosen over
  deleting it and keeping a copy with the conversation.
- **Chosen by Claude, told to the owner:** the changes are saved in one transaction with the answer, and each fact keeps the question
  that created it and the one that ended it.
- **No memory screen (the owner, 2026-12-30).** The facts stay behind the scenes. A list with delete was built on the server and in the app,
  and removed before it was live. An older fact is removed by asking the coach to forget it.
  "Saved to memory" with Undo stays under the answer, because it is the only place in the app that shows what was saved.
- **At most 30 facts.** When it is full a new one is refused, and nothing old is deleted silently.
- **A tool in the conversation,** and not a separate call after every answer. It costs a call only when there is something to
  save, and the free tier allows 15 a minute. The cost: the model may miss a fact. A separate call is the next option if it
  misses too many.
- **All the facts are sent with every question,** because the model must see them to avoid saving one twice.
- **Privacy:** injuries are saved too, and sent to Google with every question. The free tier may use them to improve its products.

## The change of B5 (the owner, 2027-01-02)

Replaces earlier decisions about which documents there are. Those are marked in "Decisions for B5".

**What was checked,** in a side conversation: 12 questions about topics that have documents, with the search and without it, and 6 about rest, failure, deload, sore
muscles, bulking and cutting, only without it. Each was asked twice, on a made-up user. Claude judged the answers, with no blind rating by the owner,
so it is a small sample and not a proof. The questions about nutrition were not asked with the search.

- **Cost:** a median of 3.4 seconds with the search and 1.3 without it, and about twice the tokens. One try with the search got no answer in 30 seconds.
- **It helped with:** ashwagandha (without it the harm to the liver was not mentioned), counting the bench press for the triceps, sets for strength
  (without it once 3 to 6 and once 6 to 12), and shoulder pain (without it dips were once suggested).
- **It hardly helped with** how to do an exercise.
- **On the 6 questions** the model alone was reasonable and consistent, except for some points about deload, sore muscles and the size of a surplus.

**What was decided:**

- **The search keeps volume, supplements, and progression and plateaus.**
- **No documents about rest and closeness to failure, recovery and deload, or nutrition.** Instead, a few short, fixed rules in the coach's instructions.
- **How to do an exercise moves to the model's own knowledge.** The 9 `exercises-*` documents leave the search, and the files stay. Before that, one short document
  about pain in an exercise and what to replace it with.
- **Real sources with an open license (such as CC BY) may be used, with credit,** for example on one "Sources" page. The answers themselves still show no
  sources. Supplements come first, and only after a comparison with the summaries that exist. After it our summaries stayed (see `supplement-sources.md`).

## Decisions for B5 (the owner, 2026-12-30)

- **One document first, then the rest.** Training volume goes through the whole path before others are written, so that a problem
  in the search is found early. Then progression in weight and plateaus, and then nutrition.
- **No documents about rest and closeness to failure, or about recovery and deload** (the owner, 2027-01-02). They were in the plan. Asked which topic
  comes next, the owner chose nutrition and said that the rest is not needed.
  Claude told the owner that it is written here as dropped, and not as postponed. Later that day the owner chose short rules for them, and for nutrition too (see "The change of B5").
- **The coach's answer about a stuck lift stays as it is** (the owner, 2027-01-02). Claude offered an instruction to compare the last workouts first and to
  name the numbers, because the coach gave only general advice although the workouts showed the same weight for three weeks.
- **Replaced for the exercises (see "The change of B5"). Also documents about all the exercises in the library, and about supplements** (the owner, added after the first document was approved),
  so that the coach searches them for such questions. They are written after the whole path works: supplements first, then the exercises, from the chest.
- **Exercises: one file for each muscle group, with a section for each of the 58 exercises.** Chosen over 58 files, which repeat themselves and are
  slower to approve; for the search it is the same.
- **Replaced (see "The change of B5"). Exercise documents only explain how to do each exercise** (the owner, 2026-12-30): setup, movement, common mistakes and when to choose it. The owner's reason: how to
  do an exercise is a common question, and a document can save the model work. They are common coaching practice, with no sources, also for what an
  exercise emphasizes (earlier, that needed a source). The owner first chose to mark technique apart from what studies found, and then dropped it as
  not needed, so do not offer it again. Two costs, both told to the owner before the approval: the coach may say that such an answer is based on
  research, and a search does not save tokens but costs more (see `knowledge.md`).
- **The other 49 exercises are written all at once** (the owner, 2026-12-30), and not one muscle group at a time as Claude recommended.
- **Supplements: one file, with a section for each one:** creatine, caffeine, protein powder, beta-alanine, citrulline, and common ones with weak
  evidence, such as BCAA. Every dose needs a source, and illness, medication and pregnancy are sent to a doctor.
- **A section is a chunk (Claude's choice, told to the owner).** The documents are written so that each section can be read alone, so there is
  no splitting by length and no overlap.
- **Claude writes, the owner approves each document.** They are in our own words and based on published reviews, with a link for each source.
  Chosen over the owner writing (slow) and over the model's own knowledge (nothing to check it against).
  For the volume document, four of the nine sources are not open, so only their abstracts were read: Pelland, Remmert, Schoenfeld 2019b and Spiering.
- **`gemini-embedding-2`, with 768 numbers for each chunk.** Free on the free tier, and $0.20 for a million tokens on the paid one.
  `gemini-embedding-001` is the older model, for text only. Google reports similar quality for 768 and for the full 3,072, and an index of
  pgvector on the `vector` type takes up to 2,000. The documents are in English, so questions in Hebrew must be measured too.
- **A `search_knowledge` tool that the model calls when it needs it,** and not a search before every question, which would cost time
  and tokens also when it is not needed. The limits stay 4 model calls and 30 seconds. The loop already runs several tools
  from one call. Building a new plan does not search for now, because it already uses all the calls.
- **A search returns at most 3 sections, with a similarity of at least 0.6.** Two were enough for all the fixed questions at first, and for all but one with 92 sections, and again for all with the 57 of today. The third is for more
  documents and wider questions. The limit drops only what is clearly unrelated: the lowest right section got 0.628 with 92 sections, and 0.7 would lose several.
- **The user does not see sources (the owner, 2026-12-30).** No links and no names of studies: the documents work behind the scenes. Links under the answer
  were built and removed before they were live. This replaces the plan that answers cite their sources. A page with credit for licensed sources is allowed since 2027-01-02.
- **Chosen by Claude, told to the owner:** the documents are in `server/knowledge/` and not in `docs/`, because they are content of the app.
- **`knowledge:check` saves the embeddings of its questions in a local file** (the owner, 2026-12-30), because a run used 220 of the 1,000 free ones a day,
  which the live coach shares (see `knowledge.md`). Tested with a made-up Gemini server: stopping at the limit, continuing, and a run with no
  calls.

## Decisions for the database connection (the owner, 2027-01-01)

How each one works is in `deployment.md`.

- **The driver stays `postgres`.** The owner first approved a move to `pg`, because Claude said that Vercel's fix does not support `postgres`. It
  does, so the move was not needed. The real cause of the hanging requests was found after that, and it is one setting of the same driver.
- **The connection is encrypted, and the server is verified by Supabase's root certificate.** Encrypting without verifying was not
  chosen, because then someone in the middle can pretend to be the database.
- **The server runs in Dublin,** next to the database.

## Open questions for B5

- **Two ranges for protein a day:** the section "Protein powder" in the supplement document says 1.4 to 2.0 g per kg and does not mention a cut, and the fixed rules say 1.6 to 2 in
  a bulk and 2 to 2.4 in a cut. Asked about protein a day, the coach gave the numbers of the rules (once, 2027-01-02). The owner was told about the difference. Whether to make them the same was not offered to the owner, who approves every change in a document.
- **The photos of the Cable Lateral Raise show another exercise:** a seated, bent-over raise for the back of the shoulders. The document, which is not searched any more,
  explains the regular one, for the side. The app still shows the photos. Found on 2026-12-30, and whether to replace the photos is for the owner to decide. The Bulgarian Split Squat has no photos.
- **Some answers are close to the limit of 30 seconds:** on 2026-12-30 answers with a search took 4 to 29 seconds, and two attempts at a plan change got no answer in
  time, during many test calls. The cause was not checked, and neither was whether it happens to one user on the live site.
- **A clear sentence about weekly sets for strength (proposal):** Claude offered to add one to the volume document, against the made-up numbers. The owner did not
  answer.
- **The wait before a new try to Google (not offered as a change):** the SDK waits about 8 seconds after an error, out of the 30 of the whole question (see "Known and not
  yet done"). The owner was told about the errors. Whether to shorten it was not discussed.
- **The fixed English sentence after a proposal:** when the model runs out of calls, a user who writes Hebrew gets it in English. The owner was told, and it was not decided.
- **The NHS page about shoulder pain,** a source of the document about pain, passed its own review date (May 2026). Check it if the document changes.
- **A topic about RAG in `learning-plan.md` (proposal):** the plan was written before this code. Not yet offered to the owner.

## Open questions for B2

- **Failed questions have no limit:** they are given back, but they also call the model. Revisit it if Gemini moves to the paid
  tier.
- **Weak days:** the tools do not tell the model which workouts were saved with `useNextTime: false`.
  Not yet raised with the owner.

## Open questions for B4

- **Asking the coach what it remembers,** and to forget something from an older chat, is now the only way to reach older facts. The second
  is measured by `coach:memory`; the first was never tried.
- **Facts that the coach replaced or removed** stay in the database for ever, marked, because Undo needs them. Whether to really delete them
  after some time is not decided.
- **A separate call that looks for facts** after every answer stays the next option, if the model misses too many in real use.

## Open questions for B3

Not decided yet:

- **The 30 seconds for a question** may be too short for a new plan when Gemini is slow (see "Known and not yet done"). The
  owner was told, and nothing was proposed yet. The client's own limit (40 seconds) must stay longer than the server's.
- **Old conversations** are kept for ever, and the user cannot see or delete them. Not yet raised with the owner.

Also look again at the rules that exist only because the user could not reply: choosing an exercise without asking, and
the confirmation on the card. Both are unchanged so far.

## Open questions

Nothing below is decided; options and a recommendation are presented to the owner
before any code.

- **Gemini's free tier and users in Europe:** by Google's terms (read on 2027-01-01), an app that is available to users in the European Economic Area, Switzerland
  or the UK may use only the paid tier. The site is public and sign-up is open. It depends on where the users are, and not on where the server
  runs. The owner was told. Decide before sharing the app there.
- **Refusing connections with no encryption in Supabase:** "Enforce SSL on incoming connections" in Database Settings. Only the owner can turn it on, and
  has not reported it. The app already connects with encryption. Turning it on closes all the open connections once, so check the live site right after.
- **Day names in the editor (A2):** new days are called "Day 1", "Day 2". Whether to call
  them "A", "B" instead, now that the order has no meaning.
- **Editing a saved workout:** A3 adds deleting only. Whether editing is needed too is left
  open.
- **Two workouts on the same day** look almost the same in the history list and on the chart,
  which show dates only. Claude offered to add the finish time; the owner did not answer.
- **A chart from the Library:** agreed as something that can be added later, not scheduled.
- **Leaving the editor with unsaved changes:** the back link and the bottom navigation
  drop the draft silently. Whether to warn is not discussed.
- **Automated tests:** none exist yet. The editor's pure helpers (`toPlanInput`,
  `validateDraft`, `moveItem`, `filterExercises`) are easy candidates; when to add tests
  is not decided.
- **Filling in weights after a copy (proposal):** a copied plan needs a weight in every set, which
  is a lot of typing. Claude offered a way to fill one weight into all the sets of an exercise;
  the owner did not answer.
- **An open plan editor and an expired login (A5):** the app moves to the login screen and the
  unsaved changes are lost. A workout is safe. Whether to protect the editor too is not decided.
- **Limiting login attempts (A5):** not built; whether and how is not decided.
- **`email` and `password_hash` as `NOT NULL`:** the owner's account now has both. The seed
  still creates the default user without them, so it would have to change too. Not decided.
- **Removing CORS (proposal):** no client needs it since every request goes through `/api`. The
  `cors` package and `CLIENT_ORIGIN` could go. Not yet offered to the owner.
- **The code that adopts an old workout draft:** `loadWorkoutDraft` gives a draft saved before
  accounts to the first user who opens the app. It can be removed once no phone holds one.
- **The `muscle-api` Vercel project:** see `deployment.md`. The owner was asked to look at it in
  Vercel and delete it if it is a leftover (again on 2026-12-27), and has not said what it is.
- **Separate test database:** there is one database for development and production, so
  migrations must be backward compatible (see `data-model.md`). Whether to add a second
  one is not decided.
- **Supabase's public roles (proposal):** `anon` and `authenticated` cannot read or write rows in any table (checked on
  2026-12-28), so the Data API exposes nothing. They still have `TRUNCATE`, which the Data API does not offer. Removing it
  is an extra protection, not urgent.
- **Linter:** none chosen (the template's `oxlint` was removed because it was not agreed).
- **Photo size:** about 65 KB each, not resized. Thumbnails only if the list feels heavy.
- **Phase B:** licensed external sources (B6), MCP transport (B8), and
  whether Vercel copes with long agent calls (if not, move only the server).

## After version 1 (agreed backlog, not scheduled)

- Asking the agent how to perform an exercise (instead of showing video): moved into B5, with the exercise documents (the owner, 2026-12-30).
- Importing a plan by pasting free text, which the agent turns into a plan the user approves.
- A weekly summary (on request), RPE (how hard each set felt), a rest timer, a deload week and
  personal records.
- Evals for the agent.
- **Coach notifications (the owner, 2026-12-27):** the coach notices things over time and sends the user a
  notification, also when they are not on the Coach screen. The owner's example: after a while on the
  same plan, training consistently and raising the weights, it suggests changing the plan. This will be an
  exception to "the agent acts only when asked", which holds until it is designed. Any change
  is still a proposal that the user approves. To decide then: what triggers a notification and how often,
  whether plain code or the model finds it (a model call without a question costs money and sends data to
  Google), and how the user turns it off. Notifications on the phone need a service worker, which the app
  does not have yet (see C1), and a scheduled job on the server.

## Related documentation

- [product.md](product.md), [architecture.md](architecture.md), [code-structure.md](code-structure.md)
- [agent.md](agent.md), [knowledge.md](knowledge.md), [coach-rules.md](coach-rules.md), [data-model.md](data-model.md), [deployment.md](deployment.md)
