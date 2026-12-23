# Implementation Plan

> Planning is done (2026-12-21). A0 is done: a live skeleton exists. A1 is in progress.
> Update the progress column as milestones finish.

## Purpose

This file tracks the agreed build order, the current progress, the next step and
the decisions that are still open.

## How we build

- Each milestone is split into very small sub-steps. After each sub-step the owner
  reviews it before the next one starts.
- The owner decides when each milestone starts. Do not begin the next one (A1) until they say so.
- **Verification in phase A:** demo each flow on a phone (or a browser in mobile
  mode), plus unit tests for the progression engine.
- **Verification in phase B:** ask the agent a fixed set of questions. Check that
  it called the right tool, retrieved the right passage, or remembered the right fact.

## Milestones

| Id | Milestone | Progress |
|---|---|---|
| A0 | New git repo inside the project folder, skeleton (React + Vite, Express), early deploy to Vercel so there is always a live link | done (2026-12-22) |
| A1 | Exercise library and the plan form | in progress (steps 1-4 done) |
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

At the end of phase A there is a complete app that can be used and shown.
The order may still be discussed. Features per milestone: `../features-index.yaml`.

## A0 outcome (done 2026-12-22)

Approved decisions, chosen by the owner (reasons in `architecture.md`, `deployment.md`):

- npm workspaces: `client/`, `server/`, `shared/` (`shared/` is still empty).
- Vite `react-ts` template. PWA is deferred to A2 and tests to A4.
- Server development with `tsx`, ESM everywhere. zod comes when there is input to validate.
- CORS, not a Vite proxy, between client and server. Addresses come from env variables.
- Public GitHub repo `muscle`, and two Vercel projects (client and API) from it.

Known issue: the cause of Vercel's type-check failure with `types: ["node"]` was not
confirmed; the line was removed (see `deployment.md`).

## Current state and next step

- Everything is committed and pushed; nothing is half done.
- A1 (exercise library and plan form) started on 2026-12-22. Sub-steps 1-4, 5a, 5b, 5c-1 and 5c-2 are done; next is
  6, the plan tables (see "A1 plan"). 5c-2 is not yet verified on Vercel.

## A1 plan (started 2026-12-22)

Decided: Drizzle ORM for database access (reasons in `architecture.md`).

Sub-steps, each reviewed by the owner before the next:

1. Decisions: screens (provisional), tables, database access layer. Done.
2. Connect to Supabase: create the project, environment variables, a DB health check.
   Done, locally and on Vercel (`GET /health/db` returns ok in both).
3. First schema: `exercises` table, first migration, seed data. Done (58 exercises,
   applied to the Supabase database; the owner reviews the seed list).
4. Exercises API: `GET /exercises`, validated with zod. Done (filters `muscle`,
   `equipment` and `q`; tested locally with curl; not yet on Vercel).
5. Exercise library screen, in three parts (decided 2026-12-23: React Router, TanStack
   Query, plain CSS with CSS variables and CSS Modules):
   - 5a. `shared/` as a compiled package with the types and lists. Done, verified on Vercel.
   - 5b. Install React Router and TanStack Query; bottom navigation and empty screens.
     Done locally (checked in a mobile-size browser); not yet verified on Vercel.
   - 5c-1. The library screen: compact rows, search and filter chips (muscle, equipment),
     filtering in the browser, state in the URL. Done locally; not yet on Vercel.
   - 5c-2. Exercise images. Decided 2026-12-23: static images only, no animation or
     video for now, from free-exercise-db (public domain, Unlicense). Done locally: 57
     of 58 exercises have two photos (details in `data-model.md`); `images` column,
     migration 0001 (already applied to the shared database), thumbnail in the list.
     Not yet on Vercel.
6. Plan tables: `plans`, `plan_days`, `planned_exercises`, each row with a `user_id`.
7. Plans API: create, read, update.
8. Plan editor screen: days, exercises, sets, rep range, weight and weight step.
9. Close: update docs and `features-index.yaml`.

## After version 1 (agreed backlog, not scheduled)

- Asking the agent how to perform an exercise (instead of showing video).
- Importing a plan by pasting free text, which the agent turns into a plan the user approves.
- A weekly summary.
- RPE (rating how hard each set felt).
- A rest timer.
- A deload week.
- Personal records.
- Evals for the agent.

## Pending decisions

- **Stall threshold:** how many sessions without progress count as a stall (A4).
- **Auth details:** where the token is stored, and whether to support password
  reset and email verification, which need an email service (A5).
- **Screens:** a provisional list exists (exercise library, my plans, plan editor,
  bottom navigation). The owner expects to change screens often, based on feedback
  and on aesthetics and usability, so the UI is kept easy to change: data layer and
  API first, UI in thin layers on top. No screen is final.
- **Linter:** none chosen. The template's `oxlint` was removed because it was not agreed.
- **App name in code:** the owner called the app `muscle` and the repo uses it, but
  the UI title, README heading and `@training/*` scope still say "Training App".
  Whether to rename is not decided.
- **Database tables:** exact tables and columns. See `data-model.md` (A1 onward).
- **Gemini models:** which chat model and which embedding model (B1, B5).
- **Usage limits:** limits on the demo account, to control AI cost (B1).
- **Knowledge doc topics:** which topics to write, and which external sources
  have a license that allows use (B5, B6).
- **MCP transport:** how the server is exposed, and how it is deployed (B8).
- **Hosting fallback:** whether Vercel copes with long agent calls; if not, move
  only the server (phase B).

## Related documentation

- [product.md](product.md)
- [architecture.md](architecture.md)
- [agent.md](agent.md)
- [data-model.md](data-model.md)
- [deployment.md](deployment.md)
