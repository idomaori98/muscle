# Learning Plan

> Status (2026-12-30): topic 1 and most of topic 2 are covered. Topics 3 to 13 remain.
> Continue from topic 3.

## Purpose

The owner goes through the code topic by topic, to be able to explain, maintain and extend it
without AI. This file records what is left, so a new session can continue from the same place.

## How a topic is taught

- In Hebrew, with code, names and technical terms in English. TypeScript is explained too.
- The real code is shown with its file and lines, and explained in small parts, with sample
  values and what breaks if a line changes. Each part ends with a stop for questions.
- Decisions written in the docs are kept apart from the teacher's own interpretation.
- The sessions are read-only: weaknesses are pointed out and not fixed.

## Covered

1. The shared contract and TypeScript: zod schemas, `z.infer`, `as const`, `PlanChange`.
2. The database: the plan, workout and coach tables, constraints and indexes. Its last part was
   skipped: `server/src/db.ts`, the Supabase pooler, the migrations and the seed.

## Remaining

Each topic builds on the ones before it.

| # | Topic | Importance | Main files |
|---|---|---|---|
| 3 | The request path, login and permissions | Critical | `server/src/index.ts`, `session.ts`, `current-user.ts`, `password.ts`, `user-store.ts`, `routes/auth.ts` |
| 4 | Plans, end to end | Critical | `server/src/routes/plans.ts`, `plan-store.ts`, `exercise-checks.ts`, `client/src/lib/draft-plan.ts`, `validate-draft.ts` |
| 5 | A workout, from start to save | Critical | `client/src/lib/workout-draft.ts`, `client/src/screens/WorkoutScreen.tsx`, `server/src/routes/workouts.ts`, `workout-store.ts` |
| 6 | History, charts and profile | Medium | `server/src/workout-store.ts`, `profile-store.ts`, `client/src/lib/exercise-metrics.ts` |
| 7 | State in the client | High | `client/src/api.ts`, `main.tsx`, `lib/current-user.ts`, `components/AuthGates.tsx` |
| 8 | A question to the coach: limit and conversation | High | `server/src/routes/coach.ts`, `coach-usage-store.ts`, `conversation-store.ts`, `client/src/screens/CoachScreen.tsx` |
| 9 | The agent loop | Critical | `server/src/coach.ts` |
| 10 | Tools, and checking the model's output | Critical | `server/src/coach-tools.ts`, `coach-data.ts` |
| 11 | Proposals and approval | Critical | `server/src/proposal-store.ts`, `routes/proposals.ts`, `client/src/components/Proposals.tsx` |
| 12 | The coach's memory | High | `server/src/coach-memory.ts`, `memory-store.ts` |
| 13 | Security, failures, deployment and extending | High | `docs/deployment.md`, `client/vercel.json`, `server/src/scripts/` |

Topic 3 was opened (the middleware order, the JWT cookie and `requireUser`), but it counts as
not done and starts again from its beginning.

## Related documentation

- [architecture.md](architecture.md)
- [code-structure.md](code-structure.md)
- [data-model.md](data-model.md)
- [agent.md](agent.md)
