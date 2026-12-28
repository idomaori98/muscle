// The tools the coach may ask for: how each one is described to the model, and what the server
// does when the model asks for it. The model never runs anything; it only names a tool.
import {
  type Equipment,
  type ExerciseSession,
  MAX_EXERCISES_PER_DAY,
  MAX_SETS_PER_PLANNED_EXERCISE,
  type Muscle,
  type PlanChange,
  type PlannedSetInput,
  plannedSetInputSchema,
  type Profile,
  requiresWeight,
} from "@training/shared";
import { z } from "zod";
import type { NamedPlan } from "./plan-store.js";
import type { NewProposal } from "./proposal-store.js";
import { type ExerciseSeed, exerciseSeeds } from "./seed/exercises.js";
import type { RecentWorkout } from "./workout-store.js";

// Where the tools read from, and where a proposal is saved. The caller builds it for one user, so no tool takes a user id and
// the model has no way to ask for someone else's data. A script can pass made-up data.
export interface CoachData {
  // The id of a library exercise, for writing it into a plan.
  getExerciseId(slug: string): Promise<string>;
  // Every workout with this exercise, oldest first.
  getExerciseHistory(slug: string): Promise<ExerciseSession[]>;
  // The last `limit` workouts, oldest first.
  getRecentWorkouts(limit: number): Promise<RecentWorkout[]>;
  // Every plan in full, newest first.
  getPlans(): Promise<NamedPlan[]>;
  // What the user said about themselves. A field they did not fill in is null.
  getProfile(): Promise<Profile>;
  // Saves changes that wait for the user's approval. It never changes the plan. Null means that the
  // plan is gone.
  saveProposal(proposal: NewProposal): Promise<{ replacedEarlier: boolean } | null>;
}

// Everything returned to the model is paid for as input, so a long result is cut.
const MAX_SESSIONS = 20;
const MAX_WORKOUTS = 10;
const MAX_EXERCISES = 6;
const MAX_PLANS = 10;
const MAX_CHANGES = 10;
const MAX_REASON_LENGTH = 300;

const slugs = exerciseSeeds.map((exercise) => exercise.slug);

// The library by main muscle, for choosing a similar exercise. A name alone is not enough: the model
// once replaced an ab exercise with a chest press.
const libraryByMuscle: Partial<Record<Muscle, string[]>> = {};
for (const { slug, primaryMuscle, equipment } of exerciseSeeds) {
  (libraryByMuscle[primaryMuscle] ??= []).push(`${slug} (${equipment})`);
}

// The sets of one exercise in a proposal, as described to the model.
const SETS_PARAMETER = {
  type: "array",
  minItems: 1,
  maxItems: MAX_SETS_PER_PLANNED_EXERCISE,
  description:
    "All the sets of the exercise after the change, also those that stay the same. For a new exercise with no logged sets, estimate a careful weight from similar exercises.",
  items: {
    type: "object",
    properties: {
      weight: {
        type: "number",
        description: "In kg. For a bodyweight exercise only the added weight, or 0.",
      },
      reps: { type: "integer" },
    },
    required: ["weight", "reps"],
  },
};

export const PROPOSAL_TOOL = "propose_plan_change";

// What the model sees. It chooses a tool by its description, so the wording matters.
export const COACH_TOOLS = [
  {
    type: "function" as const,
    name: "get_exercise_history",
    // Several exercises in one request, because every request costs a whole model call. With one at
    // a time, "how much did I squat?" went through the squat variations until the calls ran out.
    description: `Reads the user's logged sets of up to ${MAX_EXERCISES} exercises, by workout, oldest first. Use it for any question about the user's own progress, weights or reps in an exercise. Ask for everything you need in one request. If the user names a movement and not an exact exercise, such as "squat", include its variations.`,
    parameters: {
      type: "object",
      properties: {
        exercises: {
          type: "array",
          // The whole library, so the model picks real exercises instead of guessing names.
          items: { type: "string", enum: slugs },
          minItems: 1,
          maxItems: MAX_EXERCISES,
          description: "The exercises in the app's library that are closest to what the user means.",
        },
      },
      required: ["exercises"],
    },
  },
  {
    type: "function" as const,
    name: "get_recent_workouts",
    description: `Reads the user's last ${MAX_WORKOUTS} logged workouts in full: date, day name, exercises and sets, oldest first. Use it for questions about their training as a whole, such as the last workout, this week, how often they train or what they have been doing. For progress in one exercise use get_exercise_history, which goes further back.`,
    // Nothing to choose. The number is fixed, so the model cannot ask for a huge result.
    parameters: { type: "object", properties: {} },
  },
  {
    type: "function" as const,
    name: "get_plans",
    // The app has no active plan. The last workout of each plan is in the result, because the model
    // guessed which plan is in use instead of checking the workouts.
    description: `Reads the user's training plans in full, newest first: days, exercises and the target weight and reps of each set. Use it for any question about their plan or program. A plan is what they intend to do, not what they did. The plan in use is the one with the most recent lastWorkout; null means that no workout was logged with it.`,
    parameters: { type: "object", properties: {} },
  },
  {
    type: "function" as const,
    name: "get_profile",
    // "In the same request": a proposal needs up to four calls already, so a call of its own for the
    // profile would leave none for the proposal.
    description: `Reads the user's profile: body weight, height and years of strength training. Use it when the answer depends on one of them: how much the user should eat, such as protein or calories, how strong they are for their body weight, or estimating the weight of an exercise they never logged. Ask for it in the same request as the other tools you need, not after them. It cannot be changed here: the user edits it on the Account screen.`,
    parameters: { type: "object", properties: {} },
  },
  {
    type: "function" as const,
    name: PROPOSAL_TOOL,
    // The owner's rule: a proposal only on an explicit request, not when the user wants an opinion.
    description: `Proposes changes to one of the user's plans: new sets for an exercise in it (other weights or reps, more sets or fewer sets), another exercise instead of it (replaceWith), one more exercise in a day (additions), or taking an exercise out (removals). It does not change the plan: the user sees the proposal and approves or rejects it. Use it only when the user explicitly tells you to change their plan, such as "raise my bench press" "replace the bench press", "add curls" or "remove the curls". Never use it for a question or an opinion, such as "should I raise my bench press?". Call get_plans first, for the ids and the current sets. If the user wants to replace or add an exercise and does not say which one, or which day, do not ask: choose one yourself, and say in the answer what you chose. The user can reject it. Before replacing or adding an exercise, also read get_exercise_history for the new one and get_profile, both in one request, and base its weight on what was logged, or on similar exercises and the profile if nothing was. Put all the changes in one request. It cannot add days.`,
    parameters: {
      type: "object",
      properties: {
        changes: {
          type: "array",
          maxItems: MAX_CHANGES,
          description: "Changes to exercises that are already in the plan.",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: 'The id of the exercise in get_plans, such as "1.2.3".' },
              name: { type: "string", description: "The name of that exercise in get_plans." },
              replaceWith: {
                type: "string",
                enum: slugs,
                description:
                  "Only to replace the exercise: the new one, from the app's library. Leave it out to change only the sets. If the user did not name it, choose it from the same muscle in libraryByMuscle of get_plans.",
              },
              userNamedIt: {
                type: "boolean",
                description:
                  "With replaceWith: true only if the user named the new exercise in the question, false if you chose it.",
              },
              sets: SETS_PARAMETER,
            },
            required: ["id", "name", "sets"],
          },
        },
        additions: {
          type: "array",
          maxItems: MAX_CHANGES,
          description: "Exercises to add to a day that is already in the plan.",
          items: {
            type: "object",
            properties: {
              dayId: {
                type: "string",
                description:
                  'The id of the day in get_plans, such as "1.2". If the user did not name a day, the one that fits the exercise best.',
              },
              dayName: { type: "string", description: "The name of that day in get_plans." },
              exercise: {
                type: "string",
                enum: slugs,
                description: "The exercise to add, from the app's library.",
              },
              afterId: {
                type: "string",
                description:
                  'Only if the user asked for a place: the id of the exercise it comes after, such as "1.2.3", or "first". Leave it out to add it at the end of the day.',
              },
              sets: SETS_PARAMETER,
            },
            required: ["dayId", "dayName", "exercise", "sets"],
          },
        },
        removals: {
          type: "array",
          maxItems: MAX_CHANGES,
          description:
            "Exercises to take out of the plan. To put another one instead, use replaceWith. Removing the last exercise of a day also deletes the day, and the plan if it has no other day.",
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: 'The id of the exercise in get_plans, such as "1.2.3".' },
              name: { type: "string", description: "The name of that exercise in get_plans." },
            },
            required: ["id", "name"],
          },
        },
        reason: {
          type: "string",
          description: "Why, in one or two short sentences, in the language of the user's question.",
        },
      },
      required: ["reason"],
    },
  },
];

export interface ToolResult {
  // JSON text, for the model to read.
  text: string;
  isError: boolean;
}

// Runs one tool the model asked for. A request that makes no sense is an answer to the model, not
// an exception, so that it can correct itself. A failing database still throws.
export async function runCoachTool(
  name: string,
  args: Record<string, unknown>,
  data: CoachData,
): Promise<ToolResult> {
  switch (name) {
    case "get_exercise_history":
      return readExerciseHistory(args, data);
    case "get_recent_workouts":
      return readRecentWorkouts(data);
    case "get_plans":
      return readPlans(data);
    case "get_profile":
      return readProfile(data);
    case PROPOSAL_TOOL:
      return proposePlanChange(args, data);
    default:
      return failure(`Unknown tool: ${name}`);
  }
}

// The definition above is only a request to the model, so its choice is checked like any input.
const historyArgs = z.object({ exercises: z.array(z.enum(slugs)).min(1).max(MAX_EXERCISES) });

async function readExerciseHistory(
  args: Record<string, unknown>,
  data: CoachData,
): Promise<ToolResult> {
  const parsed = historyArgs.safeParse(args);
  if (!parsed.success) {
    return failure(`Give 1 to ${MAX_EXERCISES} exercises, all from the library`);
  }

  const chosen = exerciseSeeds.filter((seed) => parsed.data.exercises.includes(seed.slug));
  const exercises = await Promise.all(
    chosen.map(async ({ slug, name, equipment }) => {
      const sessions = await data.getExerciseHistory(slug);
      return {
        exercise: name,
        totalWorkouts: sessions.length,
        workouts: sessions.slice(-MAX_SESSIONS).map((session) => ({
          ...describeDate(session.finishedAt),
          sets: session.sets.map((set) => describeSet(set, equipment)),
        })),
      };
    }),
  );
  return success({ exercises });
}

async function readRecentWorkouts(data: CoachData): Promise<ToolResult> {
  const recent = await data.getRecentWorkouts(MAX_WORKOUTS);
  const workouts = recent.map((workout) => ({
    ...describeDate(workout.finishedAt),
    plan: workout.planName,
    day: workout.dayName,
    exercises: workout.exercises.map((exercise) => ({
      name: exercise.name,
      sets: exercise.sets.map((set) => describeSet(set, exercise.equipment)),
    })),
  }));
  // Counted here because the model got it wrong: asked about the week, it answered that there were
  // no workouts, with one from three days ago in front of it.
  const last7Days = workouts.filter((workout) => workout.daysAgo < 7).length;
  return success({ workoutsInLast7Days: last7Days, workouts });
}

const seedByName = new Map(exerciseSeeds.map((seed) => [seed.name, seed]));

async function readPlans(data: CoachData): Promise<ToolResult> {
  const all = await data.getPlans();
  const plans = all.slice(0, MAX_PLANS).map((plan, planIndex) => ({
    name: plan.name,
    lastWorkout: plan.lastWorkoutAt && describeDate(plan.lastWorkoutAt),
    days: plan.days.map((day, dayIndex) => ({
      id: `${planIndex + 1}.${dayIndex + 1}`,
      name: day.name,
      exercises: day.exercises.map((exercise, exerciseIndex) => ({
        // The place in the plans, for propose_plan_change. Names can repeat, and a real id is long:
        // more to pay for, and easier for the model to copy wrong.
        id: `${planIndex + 1}.${dayIndex + 1}.${exerciseIndex + 1}`,
        name: exercise.name,
        muscle: seedByName.get(exercise.name)?.primaryMuscle,
        targetSets: exercise.sets.map((set) => describeSet(set, exercise.equipment)),
      })),
    })),
  }));
  // The total tells the model when some plans were cut.
  return success({
    totalPlans: all.length,
    plans,
    libraryByMuscle,
    // Here and not only in the tool's description, because the model skipped it with all this in hand.
    beforeProposingANewExercise:
      "Call get_exercise_history for the exercise you chose, and get_profile, both in one request. Its weight must come from them.",
  });
}

async function readProfile(data: CoachData): Promise<ToolResult> {
  const { bodyWeight, heightCm, experience } = await data.getProfile();
  // In words, because a model may skip a null or fill it in by itself.
  const missing = "missing, the user did not fill it in";
  return success({
    bodyWeight: bodyWeight === null ? missing : `${bodyWeight} kg`,
    height: heightCm === null ? missing : `${heightCm} cm`,
    // "3_to_5_years" -> "3 to 5 years"
    strengthTraining: experience === null ? missing : experience.replaceAll("_", " "),
    ...((bodyWeight === null || heightCm === null || experience === null) && {
      note: "If a missing field would have helped, also with estimating a weight, tell the user which one, and that they can fill it in on the Account screen.",
    }),
  });
}

// The rules of the plan editor, so an approved proposal is always a plan that can be saved.
const setsArg = z.array(plannedSetInputSchema).min(1).max(MAX_SETS_PER_PLANNED_EXERCISE);

// An exercise that is already in a plan, as get_plans numbered it.
const plannedArg = z.object({ id: z.string().regex(/^\d+\.\d+\.\d+$/), name: z.string() });

const proposalArgs = z.object({
  changes: z
    .array(
      plannedArg.extend({
        replaceWith: z.enum(slugs).optional(),
        userNamedIt: z.boolean().default(false),
        sets: setsArg,
      }),
    )
    .default([]),
  additions: z
    .array(
      z.object({
        dayId: z.string().regex(/^\d+\.\d+$/),
        dayName: z.string(),
        exercise: z.enum(slugs),
        afterId: z.string().optional(),
        sets: setsArg,
      }),
    )
    .default([]),
  removals: z.array(plannedArg).default([]),
  // The model sometimes forgets it. Refusing for that would waste one of the few calls.
  reason: z.string().trim().max(MAX_REASON_LENGTH).default(""),
});

// Checks what the model proposes against the plans as they are now, and saves it for the user to
// decide. All or nothing: one bad change refuses the whole proposal, and the model can try again.
async function proposePlanChange(
  args: Record<string, unknown>,
  data: CoachData,
): Promise<ToolResult> {
  const parsed = proposalArgs.safeParse(args);
  if (!parsed.success) return failure(`Invalid request. ${z.prettifyError(parsed.error)}`);
  const { changes: requested, additions, removals, reason } = parsed.data;

  const total = requested.length + additions.length + removals.length;
  if (total < 1 || total > MAX_CHANGES) {
    return failure(`Give 1 to ${MAX_CHANGES} changes, additions and removals together`);
  }

  const exerciseIds = [...requested, ...removals].map((change) => change.id);
  if (new Set(exerciseIds).size < exerciseIds.length) {
    return failure("Give each exercise only once");
  }
  const ids = [...exerciseIds, ...additions.map((added) => added.dayId)];
  const planNumbers = new Set(ids.map((id) => id.split(".")[0]));
  if (planNumbers.size > 1) return failure("One request can change only one plan");

  // The same list that get_plans numbered.
  const plans = (await data.getPlans()).slice(0, MAX_PLANS);
  const plan = plans[Number([...planNumbers][0]) - 1];

  const find = (id: string, name: string) => {
    const [, dayNumber, exerciseNumber] = id.split(".").map(Number) as [number, number, number];
    const day = plan?.days[dayNumber - 1];
    const exercise = day?.exercises[exerciseNumber - 1];
    // The name catches a wrong number, which would silently change another exercise.
    if (!day || !exercise || exercise.name !== name) return null;
    const place = {
      dayIndex: dayNumber - 1,
      exerciseIndex: exerciseNumber - 1,
      dayName: day.name,
      exerciseName: name,
    };
    return { exercise, place };
  };
  const notFound = (id: string, name: string) =>
    failure(`No exercise "${name}" with the id ${id}. Take both from get_plans`);

  const changes: PlanChange[] = [];
  // The names in each day after the changes, and null where an exercise is removed.
  const namesAfter: (string | null)[][] =
    plan?.days.map((day) => day.exercises.map((exercise) => exercise.name)) ?? [];

  for (const { id, name, replaceWith, userNamedIt, sets } of requested) {
    const found = find(id, name);
    if (!found) return notFound(id, name);
    const { exercise, place } = found;

    const replacement = exerciseSeeds.find((seed) => seed.slug === replaceWith);
    if (replacement?.name === name) {
      return failure(`${name} cannot replace itself. Leave out replaceWith to change only its sets`);
    }

    // The user may ask for any exercise, but one that the model chose must train the same muscle.
    const muscle = seedByName.get(name)?.primaryMuscle;
    if (replacement && muscle && !userNamedIt && replacement.primaryMuscle !== muscle) {
      const others = libraryByMuscle[muscle]!.filter((other) => !other.startsWith(`${seedByName.get(name)!.slug} `));
      // A muscle with no other exercise has nothing better to offer.
      if (others.length > 0) {
        return failure(`${replacement.name} does not train the same muscle as ${name} (${muscle}). Choose one of: ${others.join(", ")}`);
      }
    }

    // The new sets belong to the exercise that will be there.
    const { equipment } = replacement ?? exercise;
    if (lacksWeight(sets, equipment)) return failure(needsWeight(replacement?.name ?? name));
    if (replacement) {
      namesAfter[place.dayIndex]![place.exerciseIndex] = replacement.name;
      changes.push({ kind: "replace", ...place, ...(await newExercise(replacement, sets, data)) });
      continue;
    }

    const after = toPlannedSets(sets);

    const describe = (list: PlannedSetInput[]) => list.map((set) => describeSet(set, equipment));
    if (describe(after).join() === describe(exercise.sets).join()) {
      return failure(`${name} already has exactly these sets`);
    }
    changes.push({ kind: "sets", ...place, equipment, before: exercise.sets, after });
  }

  for (const { id, name } of removals) {
    const found = find(id, name);
    if (!found) return notFound(id, name);
    namesAfter[found.place.dayIndex]![found.place.exerciseIndex] = null;
    changes.push({ kind: "remove", ...found.place });
  }

  for (const { dayId, dayName, exercise: slug, afterId, sets } of additions) {
    const dayIndex = Number(dayId.split(".")[1]) - 1;
    const day = plan?.days[dayIndex];
    if (!day || day.name !== dayName) {
      return failure(`No day "${dayName}" with the id ${dayId}. Take both from get_plans`);
    }
    const added = additions.filter((other) => other.dayId === dayId).length;
    if (day.exercises.length + added > MAX_EXERCISES_PER_DAY) {
      return failure(`${dayName} can have at most ${MAX_EXERCISES_PER_DAY} exercises`);
    }

    // The place, as the number of exercises before it.
    let position = day.exercises.length;
    if (afterId === "first") {
      position = 0;
    } else if (afterId !== undefined) {
      position = day.exercises.findIndex((_, index) => `${dayId}.${index + 1}` === afterId) + 1;
      if (position === 0) return failure(`No exercise with the id ${afterId} in ${dayName}`);
    }

    const seed = exerciseSeeds.find((candidate) => candidate.slug === slug)!;
    if (lacksWeight(sets, seed.equipment)) return failure(needsWeight(seed.name));
    changes.push({
      kind: "add",
      dayIndex,
      dayName,
      position,
      // As the day will be: the exercise before it may be replaced or removed in the same proposal.
      afterExerciseName:
        namesAfter[dayIndex]!.slice(0, position).findLast((name) => name !== null) ?? null,
      ...(await newExercise(seed, sets, data)),
    });
  }

  // What is left with no exercises is deleted. It is written in the proposal, so the user approves it.
  const emptyDays = (plan?.days ?? []).flatMap(({ name }, dayIndex) => {
    const empty =
      namesAfter[dayIndex]!.every((exercise) => exercise === null) &&
      !changes.some((change) => change.kind === "add" && change.dayIndex === dayIndex);
    return empty ? [{ kind: "remove-day" as const, dayIndex, dayName: name }] : [];
  });
  const deletesPlan = plan !== undefined && emptyDays.length === plan.days.length;
  if (deletesPlan) changes.push({ kind: "remove-plan" });
  else changes.push(...emptyDays);

  const saved =
    plan && (await data.saveProposal({ planId: plan.id, planUpdatedAt: plan.updatedAt, changes, reason }));
  if (!saved) return failure("The plan does not exist any more");
  const estimated = changes.flatMap((change) =>
    (change.kind === "replace" || change.kind === "add") && change.weightIsEstimate
      ? [change.newExerciseName] : [],
  );
  return success({
    // Said in words, because a model that gets "ok" tells the user that the plan was changed.
    status: "Waiting for the user's approval. The plan has not changed.",
    plan: plan.name,
    replacedAnEarlierProposal: saved.replacedEarlier,
    // So that the answer can say it too. The model does not always do it, so the card does.
    ...(emptyDays.length > 0 && {
      warnTheUser: deletesPlan
        ? "No exercise is left, so approving deletes the whole plan."
        : `Approving also deletes these days, which have no exercise left: ${emptyDays.map((day) => day.dayName).join(", ")}`,
    }),
    ...(estimated.length > 0 && { neverLoggedSoWeightIsAnEstimate: estimated }),
  });
}

const lacksWeight = (sets: PlannedSetInput[], equipment: Equipment) =>
  requiresWeight(equipment) && sets.some((set) => !set.weight);

const needsWeight = (name: string) => `${name} needs a weight above 0 in every set`;

// In a plan, no added weight is null.
const toPlannedSets = (sets: PlannedSetInput[]) =>
  sets.map(({ weight, reps }) => ({ weight: weight || null, reps }));

// The part of a change that is the same for a replaced exercise and for an added one.
async function newExercise(seed: ExerciseSeed, sets: PlannedSetInput[], data: CoachData) {
  const history = await data.getExerciseHistory(seed.slug);
  const after = toPlannedSets(sets);
  return {
    newExerciseId: await data.getExerciseId(seed.slug),
    newExerciseName: seed.name,
    after,
    // Checked here and not left to the model, which may not say that it guessed.
    weightIsEstimate: history.length === 0 && after.some((set) => set.weight !== null),
  };
}

function success(result: object): ToolResult {
  return { text: JSON.stringify({ today: isoDay(new Date()), ...result }), isError: false };
}

function failure(error: string): ToolResult {
  return { text: JSON.stringify({ error }), isError: true };
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

// How long ago is counted here, because the model does not know the date and is weak at counting days.
function describeDate(finishedAt: string) {
  const day = isoDay(new Date(finishedAt));
  const daysAgo = Math.round((Date.parse(isoDay(new Date())) - Date.parse(day)) / 86_400_000);
  return { date: day, daysAgo };
}

// "80 kg x 5". On a bodyweight exercise the weight is only what was added.
function describeSet({ weight, reps }: PlannedSetInput, equipment: Equipment) {
  if (equipment !== "bodyweight") {
    // Only in a plan saved before a weight was required.
    return weight === null ? `no weight set x ${reps}` : `${weight} kg x ${reps}`;
  }
  return weight ? `bodyweight + ${weight} kg x ${reps}` : `bodyweight x ${reps}`;
}
