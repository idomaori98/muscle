// The tools the coach may ask for: how each one is described to the model, and what the server
// does when the model asks for it. The model never runs anything; it only names a tool.
import type { ExerciseSession, WorkoutSetInput } from "@training/shared";
import { type ExerciseSeed, exerciseSeeds } from "./seed/exercises.js";

// Where the tools read from. The caller builds it for one user, so no tool takes a user id and
// the model has no way to ask for someone else's data. A script can pass made-up data.
export interface CoachData {
  // Every workout with this exercise, oldest first.
  getExerciseHistory(slug: string): Promise<ExerciseSession[]>;
}

// Everything returned to the model is paid for as input, so an old history is cut.
const MAX_SESSIONS = 20;

// What the model sees. It chooses a tool by its description, so the wording matters.
export const COACH_TOOLS = [
  {
    type: "function" as const,
    name: "get_exercise_history",
    description:
      "Reads the user's logged sets of one exercise, by workout, oldest first. Use it for any question about the user's own progress, weights or reps in an exercise.",
    parameters: {
      type: "object",
      properties: {
        exercise: {
          type: "string",
          // The whole library, so the model picks a real exercise instead of guessing a name.
          enum: exerciseSeeds.map((exercise) => exercise.slug),
          description: "The exercise in the app's library that is closest to what the user means.",
        },
      },
      required: ["exercise"],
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
  if (name !== "get_exercise_history") {
    return { text: JSON.stringify({ error: `Unknown tool: ${name}` }), isError: true };
  }
  // The enum is only a request to the model, so its choice is checked like any other input.
  const exercise = exerciseSeeds.find((seed) => seed.slug === args.exercise);
  if (!exercise) {
    return { text: JSON.stringify({ error: "No such exercise in the library" }), isError: true };
  }

  const sessions = await data.getExerciseHistory(exercise.slug);
  const result = {
    exercise: exercise.name,
    // The model does not know the date, and needs it to say how long ago something was.
    today: new Date().toISOString().slice(0, 10),
    totalWorkouts: sessions.length,
    workouts: sessions.slice(-MAX_SESSIONS).map((session) => ({
      date: session.finishedAt.slice(0, 10),
      sets: session.sets.map((set) => describeSet(set, exercise.equipment)),
    })),
  };
  return { text: JSON.stringify(result), isError: false };
}

// "80 kg x 5". On a bodyweight exercise the weight is only what was added.
function describeSet({ weight, reps }: WorkoutSetInput, equipment: ExerciseSeed["equipment"]) {
  if (equipment !== "bodyweight") return `${weight} kg x ${reps}`;
  return weight > 0 ? `bodyweight + ${weight} kg x ${reps}` : `bodyweight x ${reps}`;
}
