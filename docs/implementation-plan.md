# Implementation Plan

> Status as of 2026-12-25: A0 and A1 are done and live. A2 (today's workout and set
> logging) is in progress: the whole workout flow (pick a day, fill in the sets, Finish) and
> its API are live; the owner has still to do a real workout on a phone. Installing
> to the home screen is deployed. Left in A2: drop the unused `users.active_plan_id`.
> Update the progress column as milestones finish.

## Purpose

This file tracks the agreed build order, the progress, the next step, and the
decisions: which are approved, which are only proposals, and which are still open.

## How we build

- Each milestone is split into very small sub-steps. The owner reviews each sub-step
  before the next one starts, and decides when each milestone starts.
- For a step, the usual cycle is: build and test locally, explain it in Hebrew, wait for
  the owner's approval, commit, then push when the owner says so, then check the live
  site (the API with `curl`, the client in a browser at phone size).
- **Verification:** in phase A, demo each flow on a phone (or a browser in mobile mode)
  and unit-test the progression engine. In phase B, ask the agent a fixed set of
  questions and check that it called the right tool, retrieved the right passage, or
  remembered the right fact.
- The owner types secrets (such as `DATABASE_URL`) into `server/.env` and into Vercel
  themselves. `server/.env` is git-ignored.

## Milestones

| Id | Milestone | Progress |
|---|---|---|
| A0 | Repo, skeleton (React + Vite, Express), early deploy to Vercel | done (2026-12-22) |
| A1 | Exercise library and the plan form | done (2026-12-25) |
| A2 | Today's workout and set logging. Installable to the home screen | in progress (workout flow deployed) |
| A3 | History and charts | not started |
| A4 | Progression engine (plain code + tests) | not started |
| A5 | Sign-up, onboarding profile, per-user data separation, demo account | not started |
| B1 | First model call: post-workout summary, text only (prompt, cost, AI failure) | not started |
| B2 | Tools: agent loop, read tools, `propose_plan_change` with approve and reject | not started |
| B3 | Chat: conversation history, free requests, building a plan in conversation | not started |
| B4 | Memory: the agent saves facts, and a memory screen with delete | not started |
| B5 | RAG on our own knowledge docs: chunking, embeddings, vector search, cited answers | not started |
| B6 | RAG on the exercise library, then licensed external sources with attribution | not started |
| B7 | Skills: split the general instructions into per-task skill files | not started |
| B8 | MCP server: move the tools to MCP. The agent and Claude Desktop both connect | not started |
| C1 | Offline: local storage and sync. Last, because it touches every layer | not started |

At the end of phase A there is a complete app that can be used and shown. The order may
still be discussed. Features per milestone: `../features-index.yaml`.

## A1 steps (done)

Steps 1-5 are done and live (each verified on Vercel). Reasons are in `architecture.md`.

1. Decisions on screens, tables and database access.
2. Supabase connection and `GET /health/db`.
3. `exercises` table, first migration, seed of 58 exercises.
4. `GET /exercises`, validated with zod.
5. Exercise library screen: `shared/` package (5a), router, query cache and bottom
   navigation (5b), list with search and filters (5c-1), photos (5c-2).

Step 6 is done:

6. Plan tables: `users`, `plans`, `plan_days`, `planned_exercises`, each row with a `user_id`
   (details in `data-model.md`). Migration 0002 is applied to the shared database and the
   seed creates the fixed user.

Step 7 is done and verified on the live API (checked with `curl`, including the CORS
preflight for `PUT` from the client's origin; there are no automated tests yet):

7. Plans API: `GET /plans`, `GET /plans/:id`, `POST /plans`, `PUT /plans/:id` (7a shared
   schemas, 7b create and read, 7c update). Design in "Decisions for step 7" below and in
   `code-structure.md`.

Step 8 is done (sub-steps in "Decisions for step 8"). 8a: the Plans list
screen with its empty state and the three routes; `/plans/new` and `/plans/:id` show a
placeholder editor. Checked in the browser at phone size, with the empty state against the
live API and the list with a mocked response (no plans were created in the database).
8b: the editor shell (load an existing plan or start empty, plan name, day tabs,
add, rename and delete days). Moving days was built and then removed at the owner's
request: it is rarely needed, and can be added back if it proves necessary. Checked in
the browser at phone size, including "not found" for an unknown id.

8c: exercises in a day. "Add exercise" opens the bottom-sheet picker (search and
filters, shared with the Library screen); each exercise can move up, move down or be
removed; new ones get default sets, reps and step until 8d makes them editable. Checked in
the browser at phone size (add, search, move, remove, Escape closes), and the Library
screen was re-checked after sharing its row and filter code with the picker.

8d: each exercise has sets, reps min and max, weight and weight step fields,
validated live with the shared zod schema (own messages per field, red border, a warning
mark on the day tab). Checked in the browser at phone size with valid and invalid values
(0 sets, min above max, three decimals, zero step, text, a comma decimal).

8e: a sticky Save button validates everything (plan and day names, a day needs an
exercise), sends `POST` or `PUT`, refreshes the list and returns to it; a failed save
keeps the editor open with a message. Checked in the browser at phone size with a
mocked save (the empty-plan errors, a failed request, and the exact body of the `POST`).

Step 8 was pushed and deployed on 2026-12-24.

Step 9 (close A1) is done. On 2026-12-25 the live database held two plans saved through
the app. On the live site at phone size, the Plans screen lists both, and opening one
loads its name, day, exercises and numbers into the editor. Saving a change to an existing
plan from the live editor was not checked (`PUT` itself was checked with `curl` in step 7).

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

## Decisions for step 6 (approved 2026-12-23)

- A `users` table now, with one fixed seeded user, instead of a bare uuid or a string.
- Integer `position` for order. Cascade down the plan tree, restrict on library exercises.
- Progression settings as plain columns, `working_weight` nullable, weights `numeric`.

## Decisions for step 7 (approved 2026-12-23)

- The whole plan travels in one request: `POST /plans`, `GET /plans/:id` (nested days and
  exercises), `PUT /plans/:id` (replace, in one transaction) and `GET /plans` (list). The
  replace keeps no row ids; revisit (upsert by id) if the agent needs stable ids (B2).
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

## Decisions for step 8 (approved 2026-12-23)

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
  rolled-back transaction; no client uses it yet.
- **`GET /workouts/last-sets` (approved 2026-12-25):** one request for all the exercises of the
  day. "Last" goes by the finish time, so saving an older workout late does not win. With no
  last time, the screen will show the plan's numbers. Checked like `POST /workouts`.
- **An untouched field means "same as last time" (the owner, 2026-12-25):** what was not typed
  is saved with the grey number, for weight and reps separately. Chosen over a check button on
  each set.
- **Starting (built 2026-12-25):** every plan opens the day list first, also a plan with one
  day (chosen by Claude: one simple flow, and it shows what is in the workout). One workout at
  a time. The screen is built in three parts: starting, the set fields, and Finish.
- **A remove button on each set, and "Add set" (the owner, 2026-12-25):** an untouched set is
  saved, so a set that was not done is removed. An exercise with no sets is skipped.
- **Set fields (built 2026-12-25):** checked in the browser at phone size, the first time
  against the real API and "last time" with a mocked answer, because no workout is saved yet.
- **Finish (built 2026-12-25):** when an exercise is done for the first time there are no grey
  numbers, so Finish asks for the missing ones (proposed, not objected to by the owner). The
  whole flow was checked in the browser at phone size against a server whose writes were
  rolled back: a failed request, a lost reply (one workout, not two), the next workout showing
  the saved numbers, and a weak day leaving them as they were. Deployed on 2026-12-25 and opened on the live site without saving; not
  tried on a real phone.
- **Home screen (2026-12-25):** the owner chose the dumbbell icon. The app's name is "Muscle"
  (proposed, not objected to by the owner); the `@training/*` package names stay, because the
  user never sees them. No service worker: opening offline belongs to C1, and a cached old
  version is a problem we do not need yet. Not tried on a real phone.
- **Superseded:** an active plan (`PUT /active-plan`, `isActive` in `GET /plans`, a "Set
  active" button) was built and deployed on 2026-12-25, then removed the same day. Only the
  unused column `users.active_plan_id` is left. The live server no longer reads it, so a
  migration can drop it now.

## Open questions

Nothing below is decided; options and a recommendation are presented to the owner
before any code.

- **Day names in the editor (A2):** new days are called "Day 1", "Day 2". Whether to call
  them "A", "B" instead, now that the order has no meaning.
- **Deleting a plan:** step 7 has no `DELETE /plans/:id` (it was not in the step). Whether
  and when to add it is not decided. It matters now: the editor creates plans in the
  one shared database, and a plan cannot be removed through the app.
- **Leaving the editor with unsaved changes:** the back link and the bottom navigation
  drop the draft silently. Whether to warn is not discussed.
- **Automated tests:** none exist yet. The editor's pure helpers (`toPlanInput`,
  `validateDraft`, `moveItem`, `filterExercises`) are easy candidates; when to add tests
  is not decided (the progression engine in A4 is already agreed to be tested).
- **`working_weight` and whole-plan replace (A4):** `PUT` replaces the whole plan with what
  the editor sends. When the progression engine starts changing `working_weight`, an editor
  that saved a stale value could overwrite it, and replacing gives days and exercises new
  ids. Whether to switch to an upsert by id or keep progression state elsewhere is not
  decided; revisit it at A4 or when the agent needs stable ids (B2).
- **Stall threshold:** how many sessions without progress count as a stall (A4).
- **Auth details:** where the token is stored, and whether to support password reset and
  email verification, which need an email service (A5).
- **Separate test database:** there is one database for development and production, so
  migrations must be backward compatible (see `data-model.md`). Whether to add a second
  one is not decided.
- **Linter:** none chosen (the template's `oxlint` was removed because it was not agreed).
- **Photo size:** about 65 KB each, not resized. Thumbnails only if the list feels heavy.
- **Phase B:** Gemini chat and embedding models (B1, B5), demo-account usage limits (B1),
  knowledge doc topics and licensed external sources (B5, B6), MCP transport (B8), and
  whether Vercel copes with long agent calls (if not, move only the server).

## After version 1 (agreed backlog, not scheduled)

- Asking the agent how to perform an exercise (instead of showing video).
- Ready-made plan templates (such as A/B or full body), which the user can edit or save
  as they are.
- Importing a plan by pasting free text, which the agent turns into a plan the user approves.
- A weekly summary, RPE (how hard each set felt), a rest timer, a deload week and
  personal records.
- Evals for the agent.

## Related documentation

- [product.md](product.md), [architecture.md](architecture.md), [code-structure.md](code-structure.md)
- [agent.md](agent.md), [data-model.md](data-model.md), [deployment.md](deployment.md)
