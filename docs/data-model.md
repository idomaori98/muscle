# Data Model

> Status: concepts agreed in planning (2026-12-21). The `exercises`, `users` and plan tables
> exist (A1). The other entities below are still conceptual. The code is the source of truth:
> `server/src/schema.ts`.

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

- A **user** has a **profile**: body weight, height, experience and current lifts.
- A user has **plans**. A plan has **training days**. A day has **planned
  exercises**, and each one references an **exercise** in the library.
- A planned exercise holds the progression settings: number of sets, rep range
  (min–max), working weight and weight step.
- A user has **workouts**. A workout has **sets**. Each set records the weight and
  the reps for one exercise.
- The agent creates **proposals**: pending plan changes that the user approves or
  rejects (B2).
- The agent saves **memories**: personal facts that the user can delete (B4).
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

**`users`**: `id`, `active_plan_id`, `created_at`. Before sign-up (A5) there is one fixed row
(`DEFAULT_USER_ID` in `server/src/default-user.ts`), created by `npm run db:seed`. A5 adds
email and password columns, so no plan row has to change.

- `active_plan_id` is the plan that "today's workout" follows (A2). It is null when none is
  chosen, and deleting that plan sets it back to null (`SET NULL`). The foreign key does not
  check who owns the plan, so the server must. Added by migration 0003. `PUT /active-plan`
  sets it, and creating a plan sets it when it is null.

**`plans`** (`user_id`, `name`, timestamps) → **`plan_days`** (`plan_id`, `name`, `position`)
→ **`planned_exercises`** (`plan_day_id`, `exercise_id`, `position`, `sets`, `rep_min`,
`rep_max`, `working_weight`, `weight_step`).

- Every row carries `user_id`, even children whose owner follows from the parent. This keeps
  "this user's rows" queries simple and eases offline sync (C1); the API keeps the
  child's `user_id` equal to the parent's by copying one value to every row on save
  (`createPlan` in `server/src/plan-store.ts`).
- Deleting a user, plan or day cascades down. An exercise used in a plan cannot be deleted
  from the library (`RESTRICT`). Workout sets (A2) will reference `exercises` directly, so
  deleting a plan never erases history.
- Days have no weekday: `position` orders them as a rotation (see `implementation-plan.md`).
- `position` orders days and exercises. It is not unique, so reordering can update rows one
  by one.
- Progression settings are plain columns. `working_weight` is null until the first workout.
  Weights are `numeric` (exact), which Drizzle returns as strings, so the API converts.
  Check constraints: `sets > 0` and `0 < rep_min <= rep_max`.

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

The schema is TypeScript (`server/src/schema.ts`). After a change run
`npm run db:generate -w @training/server` to write a SQL file into `server/drizzle/`,
review it, then `npm run db:migrate -w @training/server` to apply it. The SQL files are
committed, so the history of the schema is in git.

There is one database for development and production. So a migration is applied before
the code that needs it is deployed, and it must be backward compatible with the code
that is live at that moment: add columns (with a default) rather than rename or drop. `push` is not used because it leaves
no history. Both commands run from the developer's machine against `DATABASE_URL`.

## Rules from planning

- Every per-user row belongs to a user from day one, even before sign-up exists.
- The design should make offline sync (C1) easy to add later.
- The exercise library stays in the app schema, because plans reference it.

## Queries the design must support

- "The last N sessions of exercise X for this user." The progression engine and
  stall detection need this.
- The weight over time per exercise, for the charts.
- One query that searches exercises by meaning and filters by the user's data
  (equipment, rejected exercises).

## Related documentation

- [architecture.md](architecture.md)
- [agent.md](agent.md)
