# Product

> Status: agreed plan (2026-12-21). Built so far: the exercise library, the plan editor
> (A1), logging a workout (A2), history with charts (A3), accounts with a
> profile (A5), guest mode, and a chat with a coach that answers also from the user's plans, logged workouts and profile (B1 to B3). It can also propose new sets for a planned exercise, another exercise in its place, one more exercise in a day, or removing one, which the user approves. It remembers lasting facts that the user tells it (B4). The other flows below are still plans.

## Purpose

A mobile-first PWA for experienced strength-training lifters. Users manage a
training plan and log sets at the gym. An AI coach agent answers
when asked, for example about progression. The agent changes the
plan only after the user approves.

It is a portfolio project. Every part must be simple enough for the owner to
explain in depth in an interview.

## Core principles

- **Mobile first.** The app is designed for a phone screen and installable as a PWA.
  An interviewer can open it from a link.
- **App first, agent second.** Phase A is a complete app with no AI. The agent
  comes in phase B, one concept per milestone.
- **AI never blocks the app.** Logging a set never depends on AI. If the agent is
  down, the app still works.
- **The agent advises when asked.** Nothing changes the plan automatically. The agent
  explains its proposals.
- **Human in the loop.** The agent only proposes changes. The user approves or
  rejects each one.
- **English UI and README.** The agent replies in the user's language.

## Main user flows

0. Exercise library (built): browse the shared catalog, search by name, filter by
   muscle and equipment, and see two photos per exercise. No video or animation for
   now; a user who wants to know how to perform an exercise will ask the agent later.
1. Onboarding profile: body weight, height and experience. Optional, and the user can skip it.
2. Create a plan with a form, or in a conversation with the agent. The user chooses how
   many training days (1 to 7) and how many exercises in each day; nothing is fixed.
   A ready-made plan (see "Accounts") can also be copied as a starting point.
3. Workout (built): tap "Start workout" on a plan, pick a day (such as A, B or Full body; there
   is no "next" day) and log weight and reps for each set, with last time's numbers in faint
   grey. A box left untouched is saved with its grey number. A set that was not done is removed,
   and sets can be added. "Finish workout" asks whether to use today's numbers next time or keep
   the previous ones, so a weak day does not lower them, and saves the workout either way.
   A workout never changes the plan itself.
4. History (built): a list of past workouts, the sets of each one, deleting one, and a chart
   per exercise over time.
5. Chat with the agent (built). There is one current conversation, and "New chat" starts
   another. It acts only when the user writes to it, for example "my shoulder hurts, swap the exercise". The agent
   can also review the current plan against the user's history and data and suggest
   changes, or build a whole plan from the library's exercises. Both are proposals: the
   plan changes only after the user approves.
6. Memory (built): the agent remembers lasting facts that you tell it. Each change is shown under its answer, with Undo. There is no
   screen that lists them: they work behind the scenes, and you can ask the agent to forget one.

## Planning and progression

Each planned exercise is a list of sets, and each set has its own reps and weight (the
owner, 2026-12-25). There is no automatic progression rule. The user may ask the agent whether
to raise something, and it answers from the last few workouts. When the user tells it to change the sets, it
makes a proposal (built); an opinion alone gets no proposal.

A weight above 0 is required for every set on an exercise with external equipment (the
owner, 2026-12-25), because a set without it says nothing and would come back as the grey
number. On a bodyweight exercise it is only the added weight, so it is optional. A workout
never changes the plan: the plan is the target and the grey numbers show what was done.

## Users

- For now the app is for the owner and a few friends, not a wide audience (the owner, 2026-12-26).
- Sign-up and login (built). Every user sees only their own data.
- Guest mode: without a login, the exercise library and ready-made plans can be
  viewed, and nothing can be saved.
- Ready-made plans (built): Full Body A/B, Upper / Lower and Push / Pull / Legs. A logged-in
  user can read them for ideas, or tap "Use this plan" to open a copy in the editor, add weights
  and save it.

## Related documentation

- [implementation-plan.md](implementation-plan.md): the build order, progress and
  open decisions.
- [agent.md](agent.md): what the agent does and how.
- [architecture.md](architecture.md): the technology choices and their reasons.
