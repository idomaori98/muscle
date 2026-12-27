// The tools the coach may ask for: how each one is described to the model, and what the server
// does when the model asks for it. The model never runs anything; it only names a tool.
import type { Equipment, ExerciseSession, PlannedSetInput } from "@training/shared";
import { z } from "zod";
import type { NamedPlan } from "./plan-store.js";
import { exerciseSeeds } from "./seed/exercises.js";
import type { RecentWorkout } from "./workout-store.js";

// Where the tools read from. The caller builds it for one user, so no tool takes a user id and
// the model has no way to ask for someone else's data. A script can pass made-up data.
export interface CoachData {
  // Every workout with this exercise, oldest first.
  getExerciseHistory(slug: string): Promise<ExerciseSession[]>;
  // The last `limit` workouts, oldest first.
  getRecentWorkouts(limit: number): Promise<RecentWorkout[]>;
  // Every plan in full, newest first.
  getPlans(): Promise<NamedPlan[]>;
}

// Everything returned to the model is paid for as input, so a long result is cut.
const MAX_SESSIONS = 20;
const MAX_WORKOUTS = 10;
const MAX_EXERCISES = 6;
const MAX_PLANS = 10;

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
  const plans = all.slice(0, MAX_PLANS).map((plan) => ({
    name: plan.name,
    lastWorkout: plan.lastWorkoutAt && describeDate(plan.lastWorkoutAt),
    days: plan.days.map((day) => ({
      name: day.name,
      exercises: day.exercises.map((exercise) => ({
        name: exercise.name,
        targetSets: exercise.sets.map((set) => describeSet(set, exercise.equipment)),
      })),
    })),
  }));
  // The total tells the model when some plans were cut.
  return success({ totalPlans: all.length, plans });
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
