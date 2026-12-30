# Agent

> Status: agreed design (2026-12-21, updated 2026-12-28). Built in phase B. So far there
> is the Coach screen (B1, live), and the agent loop
> with four tools that read the user's workouts, plans and profile, and one that proposes plan
> changes (B2, live), which the user approves on the Coach screen. A proposal can change the sets of
> an exercise that is already in the plan, and replace, add or remove an exercise.
> The conversation (B3) is built and live, with a tool that proposes a whole new plan. It needs a login: a guest who opens the Coach tab is asked to log in. The memory (B4) is built and live. It has no screen of its own (see "Decisions for the memory" in `implementation-plan.md`). Everything after B4 is not built.

## Purpose

The AI coach helps the user progress when asked. It answers questions about workouts, proposes
plan changes, builds plans in conversation and handles cases that need judgment. It never
changes data on its own, except for its own memory.

## When the agent acts

Only when the user writes to it (the owner, 2026-12-26). There is no automatic summary or
proposal after a workout, and no message at any other time. So a model call, with its cost, and
sending data to the model happen only when the user asks for something.

Notifications that the coach starts are an idea for after version 1 (see the backlog in
`implementation-plan.md`). Until they are designed, this rule holds.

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
| Tools | The only way the agent reads data or acts. A write tool only creates a pending proposal. | `get_exercise_history`, `get_recent_workouts`, `propose_plan_change`, `propose_new_plan` |
| Memory | Lasting personal facts that the user said and the agent saves by itself. The user sees each change under the answer and can undo it. | "shoulder hurts on overhead press", "trains at home with dumbbells" |
| RAG | General knowledge, the same for every user, that the agent searches and answers from. | Training-principle docs we write, a similar-exercise search, then licensed external sources |
| Skills | One instruction file per task, loaded only when the task matches. The agent's general instructions stay short. | `build-program`, `workout-review`, `handle-plateau`, `injury-swap` |
| MCP server | The same tools over a standard protocol. | In Claude Desktop: "how was my training week?" |

`get_exercise_history`, `get_recent_workouts`, `get_plans`, `get_profile` and `propose_plan_change` exist. The other tool and skill names are examples from planning.

## Important design decisions

- **Mechanisms are built by hand.** The agent loop, RAG, memory and skill loading
  use the official Gemini SDK (`@google/genai`), with no framework. The goal is to
  learn each mechanism and be able to explain it.
- **RAG and memory are different things.** RAG is general knowledge that we write
  in advance. Memory is personal knowledge that the agent writes during
  conversations.
- **Human in the loop.** Every plan change is a proposal with approve and reject. The agent makes one
  only when the user explicitly asks for a change, not when they ask for an opinion.
- **Tools first, then MCP.** First the tools are defined in code. In B8 they move
  to an MCP server that the agent connects to as a client. That step shows what
  problem MCP solves.
- **MCP is provider-neutral.** The Gemini agent and Claude Desktop use the same server.
- **The app works without AI.** Logging never waits for the model.

## The model call

`server/src/coach.ts` is the only file that asks the model for an answer (`server/src/embeddings.ts` also calls Gemini, only for embeddings). It holds the model's name, the
standing instructions and the agent loop: a question in, a text answer and its token counts out. The
model remembers nothing between calls, so the instructions are sent, and paid for, every time.
In a conversation, the last 10 questions with their answers are sent before the new one, as text only, without the
results of their tools. This caps the cost, and the coach reads the plans and workouts again instead of relying on old
numbers. The instructions then let it ask a question back when a detail is missing.

`npm run coach:ask` runs it from the terminal, on made-up plans and workouts, and prints the instructions, the
tools the model asked for, the answer, the tokens and the cost, to try out a change in the wording. The script does not count toward the daily
limit, which is checked in the route (see `code-structure.md`). With `--chat` it holds a conversation, kept only in memory.

## Tools and the agent loop

`server/src/coach-tools.ts` holds the tools: the description the model sees, and the code the server
runs. The model never runs anything. It can only reply with a request, and the loop in `coach.ts`
goes on from there:

1. Send the question, the instructions and the tools.
2. If the reply asks for tools, run each one and add its result to the exchange. Then call the model
   again with the whole exchange, because Google keeps nothing (`store: false`). The model's own
   steps are sent back unchanged, as Gemini requires.
3. If the reply asks for no tool, it is the answer.

One question makes at most 4 calls. The last one is sent with no tools, and says so in the instructions.
If nothing was proposed, the instructions of that call also say so, because the model once ran out of calls and still
answered that it had changed the plan. Forbidding tools with `tool_choice` was not enough, because Gemini sometimes asked for one anyway. It may do it
even with no tools. It also has one time limit for everything, 30 seconds. When there is no answer, for this or any other reason,
but a proposal was already saved, the server answers with a fixed sentence that points to the card. If nothing was saved, the
user gets an error. The log has the reason. When the model writes a tool request that is not valid JSON (`malformed_tool_call`), the loop calls it again,
within the same 4 calls. The SDK's own limit does not stop its wait before a retry, so the loop races
against a clock of ours, and starts no new call after the time is over.

- **The model never chooses the user.** The caller passes a `CoachData` object that already belongs
  to one user, and no tool has a user id. The route builds it from the login cookie
  (`server/src/coach-data.ts`); the terminal script passes made-up plans and workouts. With no
  `CoachData` there are no tools, and the instructions say that the coach cannot see them.
- **The model's arguments are checked** like any input. A bad request returns an error to the model,
  so it can correct itself.
- **`get_exercise_history`** returns the last 20 workouts of up to 6 exercises. Several in one
  request, because every request costs a model call.
- **`get_recent_workouts`** returns the last 10 workouts in full.
- **`get_plans`** returns the plans in full, newest first, at most 10, with the library by muscle, for choosing a similar exercise. The app has no active plan, so
  each one comes with the date of its last workout. Without it the model guessed which plan is in use.
- **`get_profile`** returns body weight, height and years of training, only for a question that depends on them.
  It is read only: the user edits the profile on the Account screen. A field that was not filled in comes back as the
  word "missing" and not as null, with a note to tell the user, so that the model does not guess. Its
  description asks to call it in the same request as the other tools, because a proposal has only 4 calls.
- **`propose_plan_change`** proposes new sets for exercises that are already in one plan, another
  exercise in their place (`replaceWith`), one more exercise in a day (`additions`) or taking one out (`removals`), and saves the changes
  as a pending row in `plan_proposals` (`server/src/proposal-store.ts`). It never writes to the plan, and
  its result says so in words, so that the model does not tell the user that the plan was changed.
  - An exercise is named by its place in the plans (`"2.1.3"`: plan, day, exercise), which `get_plans`
    returns, together with its name. A real id is long and easier to copy wrong, and the name catches a
    wrong number.
  - The server checks everything again, with the rules of the plan editor. One bad change refuses the
    whole proposal, and the model gets the reason and can try again.
  - An added exercise names its day by id and name, like an exercise. It goes to the end of the day, unless the
    user asked for a place (`afterId`). If the user named no day, the model picks one and the card shows it.
  - A day that is left with no exercise is deleted, and the plan too when no day is left. The server works this
    out and writes it in the proposal as a change of its own, so the user approves exactly what is
    deleted. The result tells the model to warn the user.
  - The weight of a new exercise comes from the user's history of it. With no history the model estimates
    it from similar exercises and the profile. The server, and not the model, checks whether there is a history, and marks the change
    (`weightIsEstimate`), so the user is always warned.
  - If the user does not say which exercise to replace or add, or in which day, the coach chooses and says what it chose,
    a rule from before the conversation existed, to look at again.
  - An exercise that the coach chose as a replacement must have the same main muscle as the old one. The server checks it, because the
    model once replaced an ab exercise with a chest press. `get_plans` returns the muscle of each exercise and the library
    by muscle. Any exercise is allowed when the user named it, which the model reports in `userNamedIt`.
  - A new proposal replaces the waiting one of the same plan.
  - The user decides through `/proposals` (see `code-structure.md`), without the model.
- **`propose_new_plan`** proposes a whole new plan. It is saved in `plan_proposals`, like a change,
    and becomes a plan only when the user approves it on the Coach screen. A user has at most one that waits.
  - The coach first asks, in one message, for what is missing: days a week, goal and equipment. It reads the rest itself.
  - Each exercise has one weight and one number of reps for all its sets, because a list of sets would almost double the
    request. The server turns it into sets.
  - The server refuses an exercise that needs equipment the user does not have, or that is twice in a day, and names every
    problem at once. The model did put a cable exercise in a plan for a home gym.
  - The server compares each exercise with its last 5 workouts, by the estimated 1RM of the weakest set. If the plan is more than
    2% harder, it keeps the sets of the best of those workouts (`heavierThan`), for a warning on the card, and tells the model
    to say so. A bodyweight exercise is skipped when the body weight is missing.
  - To correct a plan that waits for approval, the model gets it from `get_plans` (`waitingNewPlan`) and sends all of it again. The
    server compares the two and returns the differences, because the model may change more than it was asked to.
- **`remember`** saves and replaces facts in the coach's memory, and **`forget`** removes them (`server/src/coach-memory.ts`). They are two
  tools because, when removing was a part of `remember`, the model sometimes asked for a `forget` tool that did not exist. See "Memory" below.
- **Days are counted in code.** Results hold today's date, how many days ago each workout was, and
  how many were in the last 7 days. The model does not know the date and counts days badly.
- **Results are kept short,** because each one is paid for as input.

## Memory

The coach's memory of the logged-in user is in the database. In the terminal scripts it is kept only while they run. A `CoachData` with
no memory means that the model is not offered the memory tools.

- **Reading:** all the facts are in the instructions of every call, numbered and with the date they were said, next to today's
  date. There is no tool for reading them, because the model must see them to know what is new.
- **Writing:** the model calls `remember` or `forget` in the same loop as the other tools. What is worth saving is the model's
  judgment, by the rules in the tool's description. The server checks what code can check: the kind is one of five, at least three quarters
  of the quoted words are in the user's new message (the model sometimes garbles a word), the fact is not there already, the number of a replaced fact exists, and there are at most 30.
- **Saving:** the tool only collects the changes, and the route saves them with the question and its answer. So an answer that
  failed leaves no fact that the user was not told about. The table is in `data-model.md`.
- **After a refused quote,** no fact of the same kind is saved in that question. The model once sent a refused fact again, with
  other words that were in the message.
- **A reminder right after the message:** the model saved facts when asked to, but missed those that came inside a
  question: 7 of the 11 messages that should change the memory. A note from the app, sent next to the user's message, fixed it. The same note in the instructions, far from the
  message, worked about half the time. It also asks about facts that are over, because in the middle of a chat the model missed a pain that
  was gone.
- **A forced decision:** asked to "remember that…", the model sometimes said that it did and saved nothing. So when the message has such a
  word and the answer came with no memory tool, the loop holds the answer and calls again with `tool_choice: "any"` and three tools:
  `remember`, `forget` and `nothing_to_change`. With the last one the held answer is used. It costs a call only in those messages.
- **The language:** the same note names the language of the answer, by the letters of the message. With a fact in Hebrew the model
  answered English questions in Hebrew, and telling it to use the language of the message was not enough.
- **Neutral wording:** the tool asks for facts with no "he" or "she", because the user reads them and the model guessed a gender in Hebrew.
- **Measuring:** `npm run coach:memory` sends fixed messages in Hebrew and English, about half of which should save nothing,
  and compares what was saved, and the language of the answer. Some of them (`new-…`) were not used to improve the wording. The model does
  not always do the same, so check a fix with several tries (`x3`).
- **Undo:** every change is shown under the answer that caused it, with Undo (see `code-structure.md`). This is what makes it
  acceptable that the coach saves without asking. It changes the memory and not the chat: the model still sees the user's message among the
  last 10 turns, but cannot save the fact from it again, because the quote must be in the new message.

## Knowledge documents

The documents in `server/knowledge/` are the source of what the coach will search. The coach searches them with the `search_knowledge` tool.

- **A section is a chunk.** A document is split at its `## ` headings, with no splitting by length and no overlap, because each section is written
  to be understood alone. `server/src/knowledge-files.ts` does it, and stops on a mistake in the document, such as a source that is cited and not listed.
- **The form of a document:** a title, a note about its status, the sections, and last a `## Sources` list. A section ends with the sources that it
  relies on. The title, the status and the list are not saved as sections.
- **The embedding** is made from the heading and the text (`server/src/embeddings.ts`). `gemini-embedding-2` has no setting for the kind of text, so it is
  written in the text itself, in the form that Google's docs give for a document. A question has its own form.
- **`npm run knowledge:index`** fills `knowledge.chunks`. It compares the files to the table, sends only new and changed sections, and deletes
  those that are gone. Each section is saved at once, so a run that failed continues from where it stopped. The owner approves a document before it runs.
- **The search** (`server/src/knowledge-store.ts`) makes an embedding of the question and returns the sections with the closest ones, with
  their similarity. It compares only rows of the same embedding model.
- **`npm run knowledge:check`** measures it on 16 fixed questions, each in English and in Hebrew: 11 with a section that answers, and 5 that no
  document answers. On 2026-12-30 the right section was first in 20 of 22, and in the first 2 in all 22. All 11 in Hebrew were first,
  although the documents are in English.
- **The similarity alone cannot tell that there is no answer.** The right section got 0.657 to 0.803, and the closest one to a question with no answer
  0.484 to 0.711. So a limit can only drop what is clearly unrelated, and the model has to judge the rest.
- **The form of the question** was compared on the same questions. "Question answering" had all in the first 2. "Search result" missed
  one, and the question as it is missed one and was weaker in Hebrew. The differences are small, and so is the test.
- **The tool** returns at most 3 sections with a similarity of at least 0.6. Its description lists what the documents cover (`KNOWLEDGE_TOPICS` in
  `server/src/coach-tools.ts`), so that the model does not spend a call on a search that cannot help. **Update it with every new document.**
- **It all stays behind the scenes** (the owner, 2026-12-30). The user sees no links and no names of studies, so the model does not get the sources at all.
  When it got them and was told to name them only if asked, it copied the names from earlier answers, and once made up researchers. Asked what an
  answer is based on, it says that it is published research and that it cannot point to a specific study.
- **The sources stay in the documents and in the table,** for whoever writes and checks a document.
- **Our own advice is sent apart from the findings,** so that the model does not present it as something that studies found. In a document it is what comes
  after "In practice: ".
- **A short follow-up needs its own search.** "And for strength?" after a question about growth was once answered with no search, and against the document. The
  instructions now say so.
- **If the search fails, the coach still answers,** from general knowledge. The other tools read the user's data, so there a failure
  stops the answer.
- **The answers can still differ from the document.** On 2026-12-30 the coach gave a weekly number of sets for strength that is not in it, in several tries.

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
