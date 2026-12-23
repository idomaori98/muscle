# Architecture

> Status: agreed decisions (2026-12-21). Only the A0 skeleton is implemented. Update this
> file as the code is written. The code becomes the source of truth.

## Purpose

This file records the technology choices and why each one was made.

## Technology stack

| Area | Choice | Reason |
|---|---|---|
| Language | TypeScript end to end | Builds on known JS, Node, React and Vite. One new thing (the language), and the frontend and server share types. |
| Frontend | React + Vite, as a PWA | Familiar from earlier projects. A PWA gives a phone experience without native mobile development. |
| Client libraries | React Router, TanStack Query, plain CSS (decided 2026-12-23, A1) | Router: every screen has a URL, so the back button and links work, and it drives the bottom navigation. TanStack Query: caching, loading and error states and request cancellation for the many screens that fetch data. CSS variables plus CSS Modules: the look is changed in one tokens file, with no extra tool to explain. |
| Backend | Express + zod | Familiar, so TypeScript stays the only new piece. zod validates request data. |
| Database | One PostgreSQL on Supabase, with pgvector | The data is relational. Embeddings live next to the data they describe. |
| Database access | Drizzle ORM (decided 2026-12-22, A1) | The schema is TypeScript code and the types are derived from it, yet queries still read like SQL, so each one can be explained. It supports pgvector for B5 and B6. |
| AI provider | Gemini, for chat and for embeddings | One provider and one key, a free tier, and already familiar. |
| Agent mechanisms | Our own code on `@google/genai`, plus the official MCP SDK | The agent loop, RAG, memory and skill loading are built by hand, so every part can be explained. No agent framework. |
| Auth | Our own, with JWT | Password hashing, token issuing and Express middleware. Details are decided in A5. |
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

## Repo structure

One git repo, organized as an npm workspaces monorepo (decided in A0):

- `client/` (`@training/client`): the React + Vite PWA.
- `server/` (`@training/server`): the Express API.
- `shared/` (`@training/shared`): code used by both sides. Today: the muscle and
  equipment lists and the `Exercise` type. Later: zod schemas.
- `package.json` at the root declares the three workspaces.

npm links the packages to each other, so both sides can write
`import { ... } from "@training/shared"` instead of fragile relative paths. One
`npm install` at the root installs everything.

Server tooling: `tsx` runs TypeScript directly in development (fast, supports
ESM, watch mode) but does not type-check, so `tsc` does the type-check and the
production build. All packages use ESM (`"type": "module"`), so there is one module
syntax across the repo. In `server/` this means relative imports need a `.js`
extension.

Client and server talk over CORS: in development they run on different origins
(ports 5173 and 3001), so the server allows exactly one origin, `CLIENT_ORIGIN`
(default `http://localhost:5173`). The client reads the API address from
`VITE_API_URL` (default `http://localhost:3001`). Both variables are set per
environment at deploy time (A0 step 6).

`shared/` is compiled with `tsc` into `shared/dist`, and the packages import that
output. The server and client builds run `tsc -b` with a project reference to
`shared/`, so it is always built first. The same happens on Vercel, whose build only
sees the server or client folder. The root `postinstall` also builds it after every
`npm install`, so local development works without extra steps. After editing `shared/`,
run `npm run build -w @training/shared` (or `npm run dev -w @training/shared` to watch).
A project that imports `@training/shared` must list it under `references` in its own
tsconfig (the client puts it in `tsconfig.app.json`). TypeScript 7 builds projects in
parallel, so a reference only on the outer "solution" file does not order the build,
and a clean build failed because the app was checked before `shared/dist` existed.
Each `tsBuildInfoFile` is kept inside `dist/`, so deleting `dist` also forces a rebuild.
We compile it, instead of importing its TypeScript source directly, because the
server's production build and Vercel's function bundler expect plain JavaScript from
packages in `node_modules`.

Alternatives considered: plain sibling folders without workspaces (types would be
imported by relative path or a tsconfig alias in both packages, which is brittle),
and separate repos for client and server (no natural way to share types, and every
API change would need two commits).

## Client structure

- `client/src/App.tsx` holds the route table (URL to screen); `main.tsx` sets up the
  router and the query cache.
- Screens are in `client/src/screens/`, shared pieces in `client/src/components/`.
- The look is controlled by CSS variables in `client/src/index.css` (colors, spacing,
  radius). Each component has its own CSS Module. The screen list is provisional, so a
  screen should stay a thin layer over the data and the API.
- The Library screen fetches the whole exercise list once (`client/src/api.ts`, cached
  by TanStack Query) and filters it in the browser. The filters (`muscle`, `equipment`,
  `q`) live in the URL, so refresh, back and shared links keep them. The server's own
  filters in `GET /exercises` are not used by the client for now; they stay for when the
  library grows (for example with external sources).
- Exercise photos are static files in `client/public/exercise-images/`. The API returns
  their paths, and the client builds the URL from its own origin (`/<path>`). They are
  lazy-loaded, 3:2 thumbnails in the list. They are not resized yet (about 65 KB each);
  small thumbnails can be generated later if the list feels heavy on mobile data.
- `client/vercel.json` rewrites every path to `index.html`. Without it, opening or
  refreshing a URL such as `/plans` on Vercel would return 404, because only
  `index.html` exists as a file.

## API conventions

- Routes live in `server/src/routes/`, one router per area, mounted in `index.ts`.
- Every input (query string now, request bodies later) is parsed with a zod schema
  before it is used. The allowed values come from the same lists the database seed
  uses, so there is one source of truth.
- Invalid input returns `400` with `{ error, issues }`, where `issues` is zod's own
  list. Unexpected failures return `500` with a generic message, and the details go to
  the server log only.
- `GET /exercises` accepts `muscle` (primary muscle only), `equipment` and `q` (a
  name search), and returns `{ exercises: [...] }` sorted by name. There is no
  pagination, because the library is about 60 rows. Search text is escaped, since
  `ILIKE` treats `%` and `_` as wildcards.

## Constraints

- The data model should make offline support (phase C) easy to add later.
- No medical advice. On pain, the agent suggests swapping the exercise and seeing
  a professional.

## Related documentation

- [product.md](product.md): the product and its flows.
- [agent.md](agent.md): the agent design.
- [data-model.md](data-model.md): the entities and the schemas.
- [deployment.md](deployment.md): hosting and environment variables.
