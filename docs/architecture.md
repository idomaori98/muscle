# Architecture

> Status: agreed decisions (2026-12-21), updated through A3 (2026-12-25). The code is the
> source of truth; how it is organized is in `code-structure.md`.

## Purpose

This file records the technology choices and why each one was made.

## Technology stack

| Area | Choice | Reason |
|---|---|---|
| Language | TypeScript end to end | Builds on known JS, Node, React and Vite. One new thing (the language), and the frontend and server share types. |
| Frontend | React + Vite, as a PWA | Familiar from earlier projects. A PWA gives a phone experience without native mobile development. |
| Client libraries | React Router, TanStack Query, plain CSS (decided 2026-12-23, A1) | Router: every screen has a URL, so the back button and links work, and it drives the bottom navigation. TanStack Query: caching, loading and error states and request cancellation for the many screens that fetch data. CSS variables plus CSS Modules: the look is changed in one tokens file, with no extra tool to explain. |
| Charts | Recharts (decided 2026-12-25, A3) | Charts as React components, with a tooltip that works on touch. It is large, so only the chart screen loads it. Chart.js (draws on a canvas) and hand-written SVG (axes and touch by hand) were the alternatives. |
| Backend | Express + zod | Familiar, so TypeScript stays the only new piece. zod validates request data. |
| Database | One PostgreSQL on Supabase, with pgvector | The data is relational. Embeddings live next to the data they describe. |
| Database access | Drizzle ORM (decided 2026-12-22, A1) | The schema is TypeScript code and the types are derived from it, yet queries still read like SQL, so each one can be explained. It supports pgvector for B5 and B6. |
| AI provider | Gemini, for chat and for embeddings | One provider and one key, a free tier, and already familiar. |
| Agent mechanisms | Our own code on `@google/genai`, plus the official MCP SDK | The agent loop, RAG, memory and skill loading are built by hand, so every part can be explained. No agent framework. |
| Auth | Our own, with JWT | One 30-day token in an `httpOnly` cookie, and passwords hashed with Node's `scrypt` (decided 2026-12-25, A5, being built). The reasons are in `implementation-plan.md`. |
| Hosting | Vercel for the frontend and Express | Worked before. If long agent calls become a problem in phase B, move only the server. |

## Data separation

There are two unrelated kinds of data:

- **App data:** users, plans, workouts, sets and agent memories. It is written by
  users and belongs to one user.
- **Knowledge data:** documents for RAG. It is shared by everyone, written by an
  indexing script, and can be rebuilt from the source files at any time.

They are separated logically, not physically: two schemas in the same database
(the app schema and `knowledge`), no links between them, and a separate code
module. The agent has read-only access to `knowledge`. Moving `knowledge` to its
own database later should then mostly mean changing a connection string.

The exercise library is shared by everyone, but plans reference it, so it stays
in the app schema. Its embeddings are stored next to each exercise.

## Alternatives considered

- **MongoDB for users and Supabase for knowledge:** rejected. User data is
  relational, and the similar-exercise search would have to cross two databases.
  MongoDB already appears in an earlier project (Kioku), so Postgres adds a second
  kind of database to the CV.
- **Plain `pg` with hand-written SQL, Prisma, `@supabase/supabase-js`:** rejected for
  database access. `pg` means maintaining types and migrations by hand. Prisma is
  heavier, hides more, and has weaker pgvector support. The Supabase client hides
  the SQL and fits poorly with our own JWT auth.
- **Supabase Auth:** recommended, but the owner chose to build auth with JWT, to learn it.
- **Claude + Voyage:** recommended, but the owner chose Gemini for its single
  provider, free tier and familiarity.
- **Agent frameworks (Vercel AI SDK, Mastra):** rejected, because they hide the
  mechanisms this project exists to learn.
- **Fastify, Hono, NestJS:** rejected for now, to keep TypeScript the only new thing.

## Constraints

- The data model should make offline support (phase C) easy to add later.
- No medical advice. On pain, the agent suggests swapping the exercise and seeing
  a professional.

## Related documentation

- [product.md](product.md): the product and its flows.
- [agent.md](agent.md): the agent design.
- [code-structure.md](code-structure.md): the monorepo, the shared package, the client and the API.
- [data-model.md](data-model.md): the entities and the schemas.
- [deployment.md](deployment.md): hosting and environment variables.
