# Implementation Plan

> Status as of 2026-12-23: A0 is done. A1 is in progress: steps 1-5 are done and live,
> step 6 (plan tables) is committed and pushed, step 7 (plans API) is in progress (7a, 7b, 7c done).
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
| A1 | Exercise library and the plan form | in progress (steps 1-7 done locally) |
| A2 | Today's workout and set logging. Installable to the home screen | not started |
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

## A1 steps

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
   seed creates the fixed user. No endpoint uses the tables yet. Not checked directly with
   a query; the migration and the seed's insert into `users` both succeeded.

Remaining:

7. Plans API: create, read, update (7a shared schemas, 7b create and read, 7c update), all done locally. Not yet checked on Vercel.
8. Plan editor screen: days, exercises, sets, rep range, weight and weight step.
9. Close A1: update docs and `features-index.yaml`.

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
- Days are a rotation in order (`position`), not tied to weekdays, so skipping Sunday and
  training Monday needs no fix: the next workout is the next day in the rotation, and the
  real date is stored on the workout (A2). An optional weekday hint can be added later as a
  nullable column.
- The client never sends `user_id`. One server function returns the current user
  (`DEFAULT_USER_ID` now, the JWT in A5), and one save function copies it to every row.
- Weights are numbers in JSON with at most two decimals; the server converts them to and
  from the `numeric` strings in one place.
- The zod schemas and `Plan` types live in `shared/`, so the editor (step 8) validates the
  same way. Sub-steps: 7a shared schemas, 7b create and read, 7c update.

## Open questions

Nothing below is decided; options and a recommendation are presented to the owner
before any code.

- **Stall threshold:** how many sessions without progress count as a stall (A4).
- **Auth details:** where the token is stored, and whether to support password reset and
  email verification, which need an email service (A5).
- **Separate test database:** there is one database for development and production, so
  migrations must be backward compatible (see `data-model.md`). Whether to add a second
  one is not decided.
- **Linter:** none chosen (the template's `oxlint` was removed because it was not agreed).
- **App name:** the owner calls it `muscle` (the repo too), but the UI title, README
  heading and `@training/*` scope say "Training App". Rename or not is open.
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
