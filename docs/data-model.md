# Data Model

> Status: concepts agreed in planning (2026-12-21). The `exercises`, `users` and plan tables
> exist (A1), and so do the workout tables (A2), the coach's question counter (B1) and the plan proposals (B2). So do the coach's conversations (B3), its memory (B4) and the knowledge sections (B5). The other entities below are still
> conceptual. The code is the source of truth: `server/src/schema.ts` and, for the `knowledge` schema, `server/src/knowledge-schema.ts`.

## Purpose

This file describes the entities the app needs, how they relate, and where they
live.

## Where data lives

One PostgreSQL database on Supabase, with pgvector, split into two schemas with
no links between them:

- **App schema:** per-user data written through the app, plus the shared
  exercise library.
- **`knowledge` schema:** RAG documents. Shared, written by an indexing script,
  and rebuildable from the source files. The agent has read-only access.

The reasons are in `architecture.md`.

## Entities and relationships (conceptual)

- A **user** has a **profile**: body weight, height and experience, all
  optional.
- A user has **plans**. A plan has **training days**. A day has **planned
  exercises**, and each one references an **exercise** in the library.
- A planned exercise has a list of planned sets, each with its reps and weight.
- A user has **workouts**. A workout has **sets**. Each set records the weight and
  the reps for one exercise.
- The agent creates **proposals**: pending plan changes that the user approves or
  rejects (B2).
- The agent saves **memories**: lasting personal facts, by itself. The user can undo a change, or ask the coach to forget one (B4).
- **Exercises** are shared by all users. Their embeddings sit next to each
  exercise, for similar-exercise search (B6).
- **Knowledge documents** are split into chunks with embeddings (B5).

## Tables built so far

**`exercises`** (shared by all users): `id` (uuid), `slug` (unique, readable key such
as `barbell-bench-press`), `name`, `primary_muscle`, `secondary_muscles` (text array),
`equipment`, `images` (text array of photo paths, empty if none), `created_at`.

- Muscle and equipment are plain text, not database enums. The allowed values live in
  `shared/src/exercise.ts` (`MUSCLES`, `EQUIPMENT`) and are enforced by the server.
  Changing a list is then a code change, with no migration. The same file defines the
  `Exercise` type that the API returns and the client uses.
- The `slug` is the seed's upsert key. `npm run db:seed` loads about 58 exercises from
  `server/src/seed/exercises.ts` and is safe to run again: existing rows keep their id,
  which plans will reference.

## Users and plan tables

**`users`**: `id`, `email`, `password_hash`, `body_weight`, `height_cm`, `experience`,
`created_at`. The two credential columns were
added by migration 0008. They are empty only for the fixed
default user (`DEFAULT_USER_ID` in `server/src/default-user.ts`, created by
`npm run db:seed`), which becomes the owner's account with `npm run account:set-owner`, so no
plan or workout row has to change. Emails are unique and stored in lowercase, which the database checks.

The profile columns (migration 0009) are null when the user did not say. They are on `users`
and not in their own table, because each user has one profile of three fields. Only the current
body weight is kept, in kg. The allowed `experience` values are in `shared/src/profile.ts`.

**`plans`** (`user_id`, `name`, timestamps) → **`plan_days`** (`plan_id`, `name`, `position`)
→ **`planned_exercises`** (`plan_day_id`, `exercise_id`, `position`).

- Every row carries `user_id`, even children whose owner follows from the parent. This keeps
  "this user's rows" queries simple and eases offline sync (C1); the API keeps the
  child's `user_id` equal to the parent's by copying one value to every row on save
  (`createPlan` in `server/src/plan-store.ts`).
- Deleting a user, plan or day cascades down. An exercise used in a plan cannot be deleted
  from the library (`RESTRICT`). Workout sets reference `exercises` directly, so
  deleting a plan never erases history.
- Days have no weekday and no "next" day: the user picks one for each workout.
- `position` is the display order of days and exercises. It is not unique, so reordering can update rows one
  by one.
- A weight may be empty only on a bodyweight exercise (the API enforces this). Weights are
  `numeric` (exact), which Drizzle returns as strings, so the API converts. Check constraints:
  `reps > 0`, `weight >= 0`, `set_number > 0`.

**`planned_sets`** (`planned_exercise_id`, `set_number`, `reps`, `weight`), migration 0006:
one row per planned set, deleted with its exercise. It replaced the rep
range, single weight and weight step of `planned_exercises`, whose columns migration 0007 dropped.

## Workout tables

Added by migration 0004. `POST /workouts` writes them, `GET /workouts` and
`GET /workouts/:id` read the history, `DELETE /workouts/:id` removes a workout, `GET /workouts/exercise-history/:exerciseId` reads one
exercise over time, and `GET /workouts/last-sets` reads the last time of each
exercise.

**`workouts`** (`user_id`, `plan_id`, `plan_name`, `day_name`, `started_at`, `finished_at`,
`use_next_time`) → **`workout_sets`** (`user_id`, `workout_id`, `exercise_id`,
`exercise_position`, `set_number`, `weight`, `reps`).

- A workout is written once, on Finish, so every row is a complete workout. Until then it
  lives only on the phone.
- `plan_name` and `day_name` are copies, so the history stays correct after the plan is
  renamed, edited or deleted (`plan_id` then becomes null). There is no link to `plan_days`,
  because saving a plan gives its days new ids.
- `use_next_time` is the answer to the question after Finish. When false, the workout stays in
  the history but is skipped when looking for the "last time" numbers.
- Two tables, not three: a set names its exercise directly, so "last time" and the charts
  read one table. The cost is that there is no place for a note on a whole exercise.
- `weight` is what was really lifted; 0 means bodyweight. Checks: `set_number > 0`,
  `weight >= 0`, `reps > 0`. A set's place in the workout is unique.
- The index on `user_id, exercise_id` serves the "last time" lookup.

## Coach usage

**`coach_usage`** (`user_id`, `day`, `questions`), migration 0010: how many questions a user asked the coach on one UTC day, for the daily limit. The user and the day
together are the primary key, so two questions sent at once update the same row and cannot create
two counters. A new day is a new row, so nothing is reset at midnight. A question with no answer is taken back, and
a counter that would reach 0 is deleted, because the table allows only numbers above 0. The questions themselves are
not stored. Rows are deleted with their user.

## Plan proposals

**`plan_proposals`** (`user_id`, `plan_id`, `plan_updated_at`, `changes`, `new_plan`, `reason`, `status`,
`created_at`, `decided_at`), migrations 0011 and 0013: plan changes, or a whole new plan, that the coach proposed.
`server/src/proposal-store.ts` writes it, and the plan too when the user approves.

- A row changes nothing by itself. The plan is written only when the user approves.
- A row is of one kind only, which the database checks: `changes` with `plan_id` and `plan_updated_at`, or `new_plan` without
  them. `plan_id` of a new plan is empty until the approval, and then it is the plan that was created, so repeating the
  approval finds it and does not create another.
- `status` is `pending`, `approved`, `rejected` or `outdated` (the plan was edited since, or a newer
  proposal replaced it). `decided_at` is empty exactly while it is pending, which the database checks.
- A plan has at most one pending proposal: a unique index that covers only the pending rows. Another one allows a user
  at most one pending new plan, because the first does not compare rows with an empty `plan_id`.
- `plan_updated_at` is the plan's `updated_at` when the proposal was made. Saving a plan gives its days
  and exercises new ids, so a proposal for a plan that was edited since must not be applied. Compare
  the two as JavaScript dates: Postgres keeps microseconds, which a JavaScript date loses.
- `changes` is JSON, unlike `planned_sets`: it is written once and read whole, and each kind of change
  has its own shape (`PlanChange` in `shared/src/proposal.ts`): new sets, with the sets before and after, or a
  replaced or added exercise, with the new exercise and its sets, or a removed exercise, and the day or plan
  deleted because of it. The cost is that the server, and not the database, must check it.
- `new_plan` is JSON for the same reason (`ProposedPlan` in `shared/src/proposal.ts`). It also holds what the user must see
  before deciding, such as the warnings about weights, which are not copied to the plan.
- `reason` is the coach's explanation, shown on the card. Decided proposals stay as history, and are
  deleted with their plan or user.

## Coach conversations

**`coach_conversations`** (`user_id`, `created_at`, `ended_at`) → **`coach_turns`** (`user_id`, `conversation_id`,
`question`, `answer`, `cut`, `created_at`), migration 0012: the chat with the coach.

- The current conversation is the one with no `ended_at`. A unique index that covers only those rows allows
  one for each user. "New chat" only sets `ended_at`, and the next question creates a conversation, so
  none is ever empty. Ended ones are kept and not shown.
- A turn is one question with its answer, in one row, because they are saved together. A question that got no
  answer is not saved.
- `cut` means that the answer reached the length limit. The results of the tools are not saved (see `agent.md`).
- Turns are deleted with their conversation, and both with their user.

## Coach memories

**`coach_memories`** (`user_id`, `kind`, `fact`, `turn_id`, `replaces_id`, `created_at`, `ended_at`, `ended_turn_id`),
migration 0014: what the coach remembers about a user, one fact in a row. `server/src/memory-store.ts` reads and writes it.

- The coach remembers the rows with no `ended_at`. When it replaces or removes a fact, the row stays with an `ended_at`, so
  that the user can undo it. Only undoing a saved fact really deletes its row.
- `turn_id` is the question in which the user said it, and `ended_turn_id` the one that ended it, so the change can be shown
  under that answer also after leaving the screen. `replaces_id` is the older fact, to bring back on undo.
- Undo deletes a new fact, and brings back the one that it replaced or that was removed. So an undone change leaves no trace.
- The changes are saved in one transaction with the question and its answer. A question with no answer changes nothing in the memory.
- The allowed kinds are in `server/src/coach-memory.ts` and are checked by the server, as with muscles. So is the limit of 30 facts:
  two questions sent at once could pass it by a little, which does no harm.
- Rows are deleted with their user. If a conversation is deleted its facts stay, with an empty `turn_id`.

## Knowledge chunks

**`knowledge.chunks`** (`document`, `heading`, `content`, `sources`, `embedding`, `embedding_model`), migration 0015: one section of a
document in `server/knowledge/` in a row, which is what a search returns.

- The files are the source of truth, so the table can be emptied and filled again. A document has one row for each heading.
- `embedding` is a pgvector `vector(768)`. The size is fixed, so changing it needs a migration.
- `embedding_model` is saved because numbers from two models cannot be compared.
- `sources` is a list of labels and links, for whoever checks the documents. The coach does not get it. It is empty when the section is only our own advice.
- There is no index on `embedding`: with a few hundred rows, comparing the question to all of them is fast and never misses a
  match, while pgvector's indexes are approximate.
- The migration first enables pgvector in the `extensions` schema, where Supabase keeps extensions. These lines were written by hand, because
  Drizzle does not create extensions.

## Exercise photos

Each exercise has up to two photos (start and end position). They come from the open
dataset free-exercise-db (Unlicense, public domain), copied unchanged into
`client/public/exercise-images/<slug>/0.jpg` and `1.jpg` (about 7.5 MB; the source is
recorded in the `ATTRIBUTION.md` there). They live in the client, so Vercel serves them
from its own origin and the installable app can cache them later. The database stores
only the paths, relative to the client site. `npm run db:seed` fills `images` from the
files that exist in that folder, so the folder is the single source of truth.

57 of the 58 exercises have photos. Bulgarian Split Squat has none: the dataset only has
a split squat without the raised rear foot, which is a different exercise. Nine use the
photos of a close variant (our exercise: photo used): Machine Chest Press: Machine Bench
Press; Cable Fly: Cable Crossover; Lat Pulldown: Wide-Grip Lat Pulldown; Dumbbell Row:
One-Arm Dumbbell Row; Cable Lateral Raise: Cable Seated Lateral Raise; Reverse Pec Deck:
Reverse Machine Flyes; Chest-Supported Row: Lying T-Bar Row; Walking Lunge: Dumbbell
Lunges; Wrist Curl: Palms-Up Dumbbell Wrist Curl Over A Bench. No video or animation.

## Migrations

The schema is TypeScript (`server/src/schema.ts` and `server/src/knowledge-schema.ts`). After a change run
`npm run db:generate -w @training/server` to write a SQL file into `server/drizzle/`,
review it, then `npm run db:migrate -w @training/server` to apply it. The SQL files are
committed, so the history of the schema is in git.

There is one database for development and production. So a migration is applied before
the code that needs it is deployed, and it must be backward compatible with the code
that is live at that moment: add columns (with a default) rather than rename or drop. To drop a
column, first deploy a schema that no longer declares it, and only then run the migration.
Not reading it is not enough: Drizzle names every declared column in an `INSERT`.
`push` is not used because it leaves no history. Both commands run from the developer's machine against `DATABASE_URL`.

## Rules from planning

- Every per-user row belongs to a user from day one, even before sign-up exists.
- The design should make offline sync (C1) easy to add later.
- The exercise library stays in the app schema, because plans reference it.

## Queries the design must support

- "The last N sessions of exercise X for this user." The agent needs this to
  advise on progression.
- The weight over time per exercise, for the charts.
- One query that searches exercises by meaning and filters by the user's data
  (equipment, rejected exercises).

## Related documentation

- [architecture.md](architecture.md)
- [agent.md](agent.md)
