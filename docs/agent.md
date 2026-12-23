# Agent

> Status: agreed design (2026-12-21). Not implemented. It is built in phase B.

## Purpose

The AI coach helps the user progress. It summarizes workouts, proposes plan
changes, builds plans in conversation and handles cases that need judgment. It
never changes data on its own.

## When the agent acts

- After every workout: a short summary, plus proposals for the next session.
- When the user writes in the chat.
- It does not message the user at any other time.

## What it does and doesn't do

- **Does:** build a plan in conversation, review the plan against the user's history
  and propose changes, propose a whole new plan from the library's exercises (it is
  created only on approval), summarize workouts, explain the
  progression engine's results, handle stalls and chat requests, and swap an
  exercise for a similar one from the library.
- **Doesn't:** save a change without approval, compute what plain code can
  compute, or give medical advice. On pain, it suggests swapping the exercise and
  seeing a professional.

## How each concept fits

| Concept | Role in the app | Examples |
|---|---|---|
| Tools | The only way the agent reads data or acts. A write tool only creates a pending proposal. | `get_plan`, `get_workout_history`, `get_progression_result`, `propose_plan_change` |
| Memory | Personal facts the agent saves between conversations. The user can see and delete them on a memory screen. | "shoulder hurts on overhead press", "trains at home with dumbbells", "rejected machines twice" |
| RAG | General knowledge, the same for every user, that the agent searches and cites. | Training-principle docs we write, a similar-exercise search, then licensed external sources |
| Skills | One instruction file per task, loaded only when the task matches. The agent's general instructions stay short. | `build-program`, `post-workout-review`, `handle-plateau`, `injury-swap` |
| MCP server | The same tools over a standard protocol. | In Claude Desktop: "how was my training week?" |

The tool and skill names above are examples from planning, not final names.

## Important design decisions

- **Mechanisms are built by hand.** The agent loop, RAG, memory and skill loading
  use the official Gemini SDK (`@google/genai`), with no framework. The goal is to
  learn each mechanism and be able to explain it.
- **RAG and memory are different things.** RAG is general knowledge that we write
  in advance. Memory is personal knowledge that the agent writes during
  conversations.
- **Human in the loop.** Every plan change is a proposal with approve and reject.
- **Tools first, then MCP.** First the tools are defined in code. In B8 they move
  to an MCP server that the agent connects to as a client. That step shows what
  problem MCP solves.
- **MCP is provider-neutral.** The Gemini agent and Claude Desktop use the same server.
- **The app works without AI.** Logging and progression never wait for the model.

## Constraints

- External RAG sources are used only when their license allows it, and always
  with attribution.
- The embedding model must stay the same for documents and for queries. Changing
  it means re-indexing everything.
- Long agent calls may hit Vercel limits. See the hosting fallback in
  `implementation-plan.md`.

## Related documentation

- [architecture.md](architecture.md)
- [data-model.md](data-model.md)
- [implementation-plan.md](implementation-plan.md)
