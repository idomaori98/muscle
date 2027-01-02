# Muscle

A mobile-first PWA for experienced strength-training lifters, with an AI coach
agent that proposes plan changes for the user to approve. It is a portfolio
project: the owner must understand every part well enough to explain it in an
interview.

Status: A0 (skeleton and first deploy) and A1 (exercise library and plan editor) are done.
A2 (workout logging) is done too: start a workout from a plan day, fill in the
sets, Finish, and install to the home screen as "Muscle". A3 (history and charts) is
done: past workouts, deleting one, and a progress chart per exercise. A5 (accounts) is done:
sign-up and login, user data needs a login and each user sees only their own, and an optional
profile. That completes phase A. Guest mode is done too: without
a login, the exercise library and ready-made plans can be viewed. Phase B has started: B1 is a
first call to the model, with a Coach screen and a daily limit on questions, done and live. B2 (tools) is
done too: the coach reads the user's workouts, plans and profile, and proposes new sets, and
replacing, adding and removing exercises, that the user approves. B3 (chat) is done, on the same model: a conversation, and proposing a whole new plan that the user approves. The coach needs a login. B4 (memory) is built and live: the coach saves facts by itself and shows them with Undo; there is no memory screen, by the owner's decision. B5 (RAG) is live with documents about volume, supplements, progression and pain in an exercise: the coach searches documents that we write and the owner approves, and the user sees no sources. No more training documents are planned. B5 was changed (2027-01-02): short fixed rules replaced some documents, and the documents about nutrition and the exercises left the search and are kept in `server/knowledge/disconnected/`. The next steps, the
decisions and the open questions are in `docs/implementation-plan.md`; read its
"Next steps" first. Anything in `docs/` beyond that is the agreed plan, not an implementation.

Environment: Node v22.23.1 and npm 10.9.8 on the owner's machine. The project
folder is its own git repo (branch `main`). The home directory is an old,
unrelated repo: never commit there.

## Technology stack

Layout: an npm workspaces monorepo with `client/`, `server/` and `shared/`
(see `docs/architecture.md`).

TypeScript end to end, React + Vite (PWA) with React Router, TanStack Query and Recharts, Express + zod, PostgreSQL on Supabase
with pgvector, Gemini (`@google/genai`) for chat and embeddings, our own JWT
auth, and Vercel hosting. The reasons are in `docs/architecture.md`.

## Development commands

Run from the repo root (npm workspaces):

- `npm install`: install all packages.
- `npm run dev -w @training/client`: Vite dev server (http://localhost:5173).
- `npm run build -w @training/client`: type-check with `tsc`, then build.
- `npm run dev -w @training/server`: Express server with auto-restart (http://localhost:3001, `GET /health`).
- `npm run build -w @training/server`: compile with `tsc` into `server/dist`.
- `npm run start -w @training/server`: run the compiled server.
- `npm run build -w @training/shared`: compile `shared/` into `shared/dist` (also runs after
  `npm install`; run it again after editing `shared/`, or use `npm run dev -w @training/shared` to watch).
- `npm run db:generate -w @training/server`: write a SQL migration from `server/src/schema.ts` and `server/src/knowledge-schema.ts`.
- `npm run db:migrate -w @training/server`: apply migrations to the database in `DATABASE_URL`.
- `npm run db:seed -w @training/server`: load the exercise library, link its photos from `client/public/exercise-images/`, and create the fixed default user (safe to repeat).
- `npm run account:set-owner -w @training/server`: set the email and password of the default user, the owner's account (asks for them; the owner runs it, never the assistant). Also resets a forgotten password.
- `npm run coach:ask -w @training/server -- "a question"`: ask the coach from the terminal, on made-up plans and workouts and the real knowledge table, and see the tools it used, the tokens and the cost. With `--chat` and no question it is a conversation, and with `--empty-profile` the made-up user has no profile.
- `npm run coach:memory -w @training/server`: measure what the coach remembers, on fixed messages and a made-up user. It takes a few minutes, because of the free tier's limit; with words it runs only the messages whose name has one of them, and `x3` asks each one three times. A full run takes about 75 of the 500 free calls a day.
- `npm run knowledge:index -w @training/server`: fill the coach's knowledge table from `server/knowledge/` (safe to repeat). With `-- --show` it only prints the sections.
- `npm run knowledge:check -w @training/server`: measure the search in that table on fixed questions, in English and Hebrew. It does not change the table. It saves the embeddings of the questions in `server/.cache/` (not in git), so only new questions use the free tier's 1,000 a day, which the live coach shares. The first run takes about 2 minutes, and later ones about 10 seconds.

Environment variables: `DATABASE_URL` (required, in `server/.env`; the Supabase
Transaction pooler string), `JWT_SECRET` (required, at least 32 characters), `GEMINI_API_KEY` (only the coach needs it), and optional `PORT` and `CLIENT_ORIGIN`, all for the server. The client has none:
it calls `/api`, which is forwarded to the server. `GET /health/db` checks the database connection.

Tests and lint commands are added when those exist.

## Working rules

- Work in very small steps. Build one sub-step, explain it in Hebrew (the code,
  the technology and why), then stop for the owner's review.
- The owner chooses languages and technologies and shares in the architecture.
  For each choice, give options with pros, cons and a recommendation.
- Do not explain TypeScript concepts unprompted. The owner asks when they want
  one (decided 2026-12-21). Still explain the code and the technology as usual.
- Use git properly: one clear commit for each approved step. Never commit an
  unapproved step. Push only after the owner says yes (the GitHub repo is public).
  Commits use the GitHub noreply email set in this repo's local git config; never
  put a real email in the history.
- Chat with the owner in Hebrew. Code, docs and the UI are in English.
- Be descriptive. Explain what is being done and why, especially for setup,
  config and external services.
- Ask before decisions that are the owner's to make, and don't reopen a decision
  they already made.

## Architectural rules

- Phase A (the app with no AI) comes before phase B (the agent).
- Logging sets never depends on AI.
- There are no automatic progression rules. The agent advises on progression when asked.
- The agent acts only when the user asks. No automatic summaries or messages. (Coach notifications are in the
  backlog for after version 1; until they are designed, this rule holds.)
- The agent never changes data directly. Write tools only create proposals that
  the user approves. The one exception is the coach's own memory (B4), where it saves by itself and the user can undo.
- App data and RAG knowledge stay in separate schemas, with no links between them.

## Documentation

- Read only the docs relevant to the current task, on demand. Do not load the
  whole `docs/` directory unless the task is a full project review.
- For a feature task, first find the feature in `features-index.yaml`.
- The code is the source of truth. If a doc conflicts with the code, fix the doc,
  and flag any conflict with agreed requirements.

### Index

- `docs/product.md`: the product goals, principles, user flows and how progression works.
- `docs/architecture.md`: the technology stack, data separation, alternatives
  considered, and the reasons for each.
- `docs/code-structure.md`: the monorepo, the shared package and its build, the client
  structure and the API conventions.
- `docs/agent.md`: the agent's behavior, how tools, memory, RAG, skills and MCP fit,
  and the agent design decisions.
- `docs/coach-rules.md`: the fixed rules in the coach's instructions (rest, failure, deload, sore muscles, bulking, cutting)
  and the source of each number.
- `docs/knowledge.md`: the documents that the coach searches (RAG): how one is written and added,
  the embeddings, the search and how it is measured.
- `docs/supplement-sources.md`: real sources about supplements, the license of each, and why our own summaries were kept.
- `docs/data-model.md`: the conceptual entities, their relationships and the
  queries the design must support, the tables built so far, and the migration workflow.
- `docs/deployment.md`: hosting on Vercel, the two projects, environment variables
  and the problems met on the first deploy.
- `docs/implementation-plan.md`: the milestones and their order, progress, next steps,
  approved decisions, open questions and the post-v1 backlog.
- `docs/learning-plan.md`: the owner's walk through the code: the topics covered, the ones
  that remain, and how a topic is taught.
- `features-index.yaml`: a machine-readable map of features with status, phase
  and dependencies.

### Maintenance (part of every task)

Whenever you implement, modify, refactor, rename or remove functionality:

1. Identify the affected documentation.
2. Update the relevant Markdown files.
3. Update `features-index.yaml` (status, docs, source files, endpoints, tests).
4. Update this file if rules, commands, architecture or doc references changed.
5. Remove obsolete information.
6. Fix broken references and file paths.
7. Create a doc when a new technical topic or significant feature appears.
8. Make sure the docs reflect the final implementation.

Do this within the same task, without being asked, and don't touch unrelated docs.

Doc rules: one topic per file, 30–100 lines, in clear English, with relative
paths, no line numbers, no large code snippets, and no speculative features.
Explain why, not only how. Don't invent reasoning.

### Before starting a task

Read this file, check `features-index.yaml`, read only the relevant docs, inspect
the relevant code, and identify dependencies and side effects.

### Definition of done

The work is complete and tested, the affected docs and `features-index.yaml` are
in sync with the code, references are valid, and no obsolete docs remain in
scope. End with a short summary: what changed, the source files, the docs
updated, whether `features-index.yaml` changed, and the key decisions.
