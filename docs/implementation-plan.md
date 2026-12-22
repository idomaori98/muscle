# Implementation Plan

> Planning is done (2026-12-21). A0 is done: a live skeleton exists. A1 is next.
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
| A1 | Exercise library and the plan form | not started |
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

## A0 sub-steps (all done)

1. Run `git init` inside the project folder, add `.gitignore` and a basic README,
   and commit the existing docs.
   The home directory is an old git repo that tracks unrelated projects, so don't use it.
2. Decide the folder structure together: one repo with the frontend, the server
   and shared types. **Decided: npm workspaces** (`client/`, `server/`, `shared/`),
   see `architecture.md`.
3. Create an empty React + Vite TypeScript app with one screen (`react-ts`
   template; PWA is deferred to A2, tests to A4, no linter yet).
4. Create an Express TypeScript server with one health route (`tsx` for
   development, ESM; zod is added later, when there is input to validate).
5. Connect the frontend to the server (CORS on the server, API address in an
   env variable; the owner chose this over a Vite proxy). The screen shows the
   result of `GET /health`.
6. Push to GitHub and deploy to Vercel. Done: public repo `muscle`, two Vercel
   projects, see `deployment.md`.

## After version 1 (agreed backlog, not scheduled)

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
- **Screens:** the list of screens and their contents. Not discussed yet.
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
