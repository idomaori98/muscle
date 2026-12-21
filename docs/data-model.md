# Data Model

> Status: concepts agreed in planning (2026-12-21). **No tables or columns are
> designed yet.** Replace this with the real schema as it is built (A1 onward).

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
