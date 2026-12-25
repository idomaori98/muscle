# Product

> Status: agreed plan (2026-12-21). Built so far: the exercise library, the plan editor
> (A1) and logging a workout (A2). The other flows below are still plans.

## Purpose

A mobile-first PWA for experienced strength-training lifters. Users manage a
training plan and log sets at the gym. After each workout an AI coach agent
summarizes the session and proposes how to progress. The agent changes the plan
only after the user approves.

It is a portfolio project. Every part must be simple enough for the owner to
explain in depth in an interview.

## Core principles

- **Mobile first.** The app is designed for a phone screen and installable as a PWA.
  An interviewer can open it from a link.
- **App first, agent second.** Phase A is a complete app with no AI. The agent
  comes in phase B, one concept per milestone.
- **AI never blocks the app.** Logging a set never depends on AI. If the agent is
  down, the app still works.
- **Rules compute, the agent judges.** Routine progression is plain, tested code.
  The agent handles cases that need judgment, and explains its proposals.
- **Human in the loop.** The agent only proposes changes. The user approves or
  rejects each one.
- **English UI and README.** The agent replies in the user's language.

## Main user flows

0. Exercise library (built): browse the shared catalog, search by name, filter by
   muscle and equipment, and see two photos per exercise. No video or animation for
   now; a user who wants to know how to perform an exercise will ask the agent later.
1. Onboarding profile: body weight, height, experience, current lifts.
2. Create a plan with a form, or in a conversation with the agent. The user chooses how
   many training days (1 to 7) and how many exercises in each day; nothing is fixed.
   Later, ready-made templates (for example A/B or full body) that the user can edit or
   save as they are (backlog).
3. Workout (built): tap "Start workout" on a plan, pick a day (such as A, B or Full body; there
   is no "next" day) and log weight and reps for each set, with last time's numbers in faint
   grey. A box left untouched is saved with its grey number. A set that was not done is removed,
   and sets can be added. "Finish workout" asks whether to use today's numbers next time or keep
   the previous ones, so a weak day does not lower them, and saves the workout either way.
   A workout never changes the plan itself.
4. End of workout: the progression engine computes the next targets, and the
   agent summarizes and proposes changes.
5. History and per-exercise progress charts.
6. Chat with the agent, for example "my shoulder hurts, swap the exercise". The agent
   can also review the current plan against the user's history and data and suggest
   changes, or build a whole plan from the library's exercises. Both are proposals: the
   plan changes only after the user approves.
7. Memory screen: see what the agent remembers about you, and delete it.

## Progression rule (double progression)

Each planned exercise has a number of sets, a rep range (min–max), a working
weight and a weight step (for example 2.5 kg).

- All sets reach the max: propose one weight step up and go back to the min.
- Within the range: keep the weight and try to add reps.
- Below the min, or no progress for several sessions: a stall, handed to the
  agent. The exact threshold is not decided yet.

## Users

- Sign-up. Every user sees only their own data.
- A demo account with a few weeks of prepared workouts, for interviewers.

## Related documentation

- [implementation-plan.md](implementation-plan.md): the build order, progress and
  open decisions.
- [agent.md](agent.md): what the agent does and how.
- [architecture.md](architecture.md): the technology choices and their reasons.
