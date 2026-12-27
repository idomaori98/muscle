# Agent

> Status: agreed design (2026-12-21, updated 2026-12-27). Built in phase B. So far there
> is one call to the model, from the Coach screen and a terminal script (B1, live). No tools yet.

## Purpose

The AI coach helps the user progress when asked. It answers questions about workouts, proposes
plan changes, builds plans in conversation and handles cases that need judgment. It never
changes data on its own.

## When the agent acts

Only when the user writes to it (the owner, 2026-12-26). There is no automatic summary or
proposal after a workout, and no message at any other time. So a model call, with its cost, and
sending data to the model happen only when the user asks for something.

## What it does and doesn't do

- **Does:** build a plan in conversation, review the plan against the user's history
  and propose changes, propose a whole new plan from the library's exercises (it is
  created only on approval), review a workout when asked, advise on progression from the last
  workouts when asked, handle chat requests, and swap an
  exercise for a similar one from the library.
- **Doesn't:** save a change without approval, compute what plain code can
  compute, or give medical advice. On pain, it suggests swapping the exercise and
  seeing a professional.

## How each concept fits

| Concept | Role in the app | Examples |
|---|---|---|
| Tools | The only way the agent reads data or acts. A write tool only creates a pending proposal. | `get_plan`, `get_workout_history`, `propose_plan_change` |
| Memory | Personal facts the agent saves between conversations. The user can see and delete them on a memory screen. | "shoulder hurts on overhead press", "trains at home with dumbbells", "rejected machines twice" |
| RAG | General knowledge, the same for every user, that the agent searches and cites. | Training-principle docs we write, a similar-exercise search, then licensed external sources |
| Skills | One instruction file per task, loaded only when the task matches. The agent's general instructions stay short. | `build-program`, `workout-review`, `handle-plateau`, `injury-swap` |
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
- **The app works without AI.** Logging never waits for the model.

## The model call

`server/src/coach.ts` is the only file that talks to Gemini. It holds the model's name, the
standing instructions and one call: a question in, a text answer and its token counts out. The
model remembers nothing between calls, so the instructions are sent, and paid for, every time.
`npm run coach:ask` runs it from the terminal and prints the instructions, the answer, the
tokens and the cost, to try out a change in the wording. The script does not count toward the daily
limit, which is checked in the route (see `code-structure.md`).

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
