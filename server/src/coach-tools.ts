// The tools the coach may ask for: how each one is described to the model, and what the server
// does when the model asks for it. The model never runs anything; it only names a tool.
import {
  type Equipment,
  type ExerciseSession,
  MAX_SETS_PER_PLANNED_EXERCISE,
  type PlanChange,
  type PlannedSetInput,
  plannedSetInputSchema,
  requiresWeight,
} from "@training/shared";
import { z } from "zod";
import type { NamedPlan } from "./plan-store.js";
import type { NewProposal } from "./proposal-store.js";
import { exerciseSeeds } from "./seed/exercises.js";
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
    name: "propose_plan_change",
    // The owner's rule: a proposal only on an explicit request, not when the user wants an opinion.
    description: `Proposes changes to exercises that are already in one of the user's plans: new sets (other weights or reps, more sets or fewer sets), or another exercise instead (replaceWith). It does not change the plan: the user sees the proposal and approves or rejects it. Use it only when the user explicitly tells you to change their plan, such as "raise my bench press" or "replace the bench press". Never use it for a question or an opinion, such as "should I raise my bench press?". Call get_plans first, for the ids and the current sets. Before replacing an exercise, also call get_exercise_history for the new one, together with get_plans, and base its weight on what was logged. Put all the changes in one request. It cannot add or remove exercises or days.`,
    parameters: {
      type: "object",
      properties: {
        changes: {
          type: "array",
          minItems: 1,
          maxItems: MAX_CHANGES,
          items: {
            type: "object",
            properties: {
              id: { type: "string", description: 'The id of the exercise in get_plans, such as "1.2.3".' },
              name: { type: "string", description: "The name of that exercise in get_plans." },
              replaceWith: {
                type: "string",
                enum: slugs,
                description:
                  "Only to replace the exercise: the new one, from the app's library. Leave it out to change only the sets.",
              },
              sets: {
                type: "array",
                minItems: 1,
                maxItems: MAX_SETS_PER_PLANNED_EXERCISE,
                description: "All the sets of the exercise after the change, also those that stay the same. For a new exercise with no logged sets, estimate a careful weight from similar exercises.",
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
              },
            },
            required: ["id", "name", "sets"],
          },
        },
        reason: {
          type: "string",
          description: "Why, in one or two short sentences, in the language of the user's question.",
        },
      },
      required: ["changes", "reason"],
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
    case "propose_plan_change":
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

async function readPlans(data: CoachData): Promise<ToolResult> {
  const all = await data.getPlans();
  const plans = all.slice(0, MAX_PLANS).map((plan, planIndex) => ({
    name: plan.name,
    lastWorkout: plan.lastWorkoutAt && describeDate(plan.lastWorkoutAt),
    days: plan.days.map((day, dayIndex) => ({
      name: day.name,
      exercises: day.exercises.map((exercise, exerciseIndex) => ({
        // The place in the plans, for propose_plan_change. Names can repeat, and a real id is long:
        // more to pay for, and easier for the model to copy wrong.
        id: `${planIndex + 1}.${dayIndex + 1}.${exerciseIndex + 1}`,
        name: exercise.name,
        targetSets: exercise.sets.map((set) => describeSet(set, exercise.equipment)),
      })),
    })),
  }));
  // The total tells the model when some plans were cut.
  return success({ totalPlans: all.length, plans });
}

const proposalArgs = z.object({
  changes: z
    .array(
      z.object({
        id: z.string().regex(/^\d+\.\d+\.\d+$/),
        name: z.string(),
        replaceWith: z.enum(slugs).optional(),
        // The rules of the plan editor, so an approved proposal is always a plan that can be saved.
        sets: z.array(plannedSetInputSchema).min(1).max(MAX_SETS_PER_PLANNED_EXERCISE),
      }),
    )
    .min(1)
    .max(MAX_CHANGES),
  reason: z.string().trim().min(1).max(MAX_REASON_LENGTH),
});

// Checks what the model proposes against the plans as they are now, and saves it for the user to
// decide. All or nothing: one bad change refuses the whole proposal, and the model can try again.
async function proposePlanChange(
  args: Record<string, unknown>,
  data: CoachData,
): Promise<ToolResult> {
  const parsed = proposalArgs.safeParse(args);
  if (!parsed.success) return failure(`Invalid request. ${z.prettifyError(parsed.error)}`);
  const { changes: requested, reason } = parsed.data;

  if (new Set(requested.map((change) => change.id)).size < requested.length) {
    return failure("Give each exercise only once");
  }
  const planNumbers = new Set(requested.map((change) => change.id.split(".")[0]));
  if (planNumbers.size > 1) return failure("One request can change only one plan");

  // The same list that get_plans numbered.
  const plans = (await data.getPlans()).slice(0, MAX_PLANS);
  const plan = plans[Number([...planNumbers][0]) - 1];

  const changes: PlanChange[] = [];
  for (const { id, name, replaceWith, sets } of requested) {
    const [, dayNumber, exerciseNumber] = id.split(".").map(Number) as [number, number, number];
    const day = plan?.days[dayNumber - 1];
    const exercise = day?.exercises[exerciseNumber - 1];
    // The name catches a wrong number, which would silently change another exercise.
    if (!day || !exercise || exercise.name !== name) {
      return failure(`No exercise "${name}" with the id ${id}. Take both from get_plans`);
    }

    const replacement = exerciseSeeds.find((seed) => seed.slug === replaceWith);
    if (replacement?.name === name) {
      return failure(`${name} cannot replace itself. Leave out replaceWith to change only its sets`);
    }

    // The new sets belong to the exercise that will be there.
    const { equipment } = replacement ?? exercise;
    if (requiresWeight(equipment) && sets.some((set) => !set.weight)) {
      return failure(`${replacement?.name ?? name} needs a weight above 0 in every set`);
    }
    // In a plan, no added weight is null.
    const after = sets.map(({ weight, reps }) => ({ weight: weight || null, reps }));
    const place = {
      dayIndex: dayNumber - 1,
      exerciseIndex: exerciseNumber - 1,
      dayName: day.name,
      exerciseName: name,
    };

    if (replacement) {
      const history = await data.getExerciseHistory(replacement.slug);
      changes.push({
        kind: "replace",
        ...place,
        newExerciseId: await data.getExerciseId(replacement.slug),
        newExerciseName: replacement.name,
        after,
        // Checked here and not left to the model, which may not say that it guessed.
        weightIsEstimate: history.length === 0 && after.some((set) => set.weight !== null),
      });
      continue;
    }

    const describe = (list: PlannedSetInput[]) => list.map((set) => describeSet(set, equipment));
    if (describe(after).join() === describe(exercise.sets).join()) {
      return failure(`${name} already has exactly these sets`);
    }
    changes.push({ kind: "sets", ...place, equipment, before: exercise.sets, after });
  }

  const saved =
    plan && (await data.saveProposal({ planId: plan.id, planUpdatedAt: plan.updatedAt, changes, reason }));
  if (!saved) return failure("The plan does not exist any more");
  const estimated = changes.flatMap((change) =>
    change.kind === "replace" && change.weightIsEstimate ? [change.newExerciseName] : [],
  );
  return success({
    // Said in words, because a model that gets "ok" tells the user that the plan was changed.
    status: "Waiting for the user's approval. The plan has not changed.",
    plan: plan.name,
    replacedAnEarlierProposal: saved.replacedEarlier,
    // So that the answer can say it too. The model does not always do it, so the card does.
    ...(estimated.length > 0 && { neverLoggedSoWeightIsAnEstimate: estimated }),
  });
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
