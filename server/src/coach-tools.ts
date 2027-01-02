// The tools the coach may ask for: how each one is described to the model, and what the server
// does when the model asks for it. The model never runs anything; it only names a tool.
import {
  EQUIPMENT,
  type Equipment,
  type ExerciseSession,
  MAX_EXERCISES_PER_DAY,
  MAX_PLAN_DAYS,
  MAX_SETS_PER_PLANNED_EXERCISE,
  type Muscle,
  type PlanChange,
  type PlannedSetInput,
  plannedSetInputSchema,
  type Profile,
  type ProposedPlan,
  requiresWeight,
} from "@training/shared";
import { z } from "zod";
import {
  checkMemoryRequest,
  FORGET_TOOL,
  type Memory,
  MEMORY_TOOL,
  type MemoryChanges,
  type MemoryKind,
  type MemoryStore,
  memoryTools,
} from "./coach-memory.js";
import type { FoundSection } from "./knowledge-store.js";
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
  // Whole new plans.
  newPlans: {
    // Saves a new plan that waits for the user's approval, instead of an earlier one that still waits.
    save(plan: ProposedPlan): Promise<{ replacedEarlier: boolean }>;
    // The one that waits now, so that the coach can correct it.
    getWaiting(): Promise<ProposedPlan | null>;
  };
  // What the coach remembers about the user. Without it the coach has no memory.
  memory?: MemoryStore;
  // The sections of the knowledge documents that are closest to a question. Without it the coach cannot search them.
  findKnowledge?(question: string): Promise<FoundSection[]>;
}

// Everything returned to the model is paid for as input, so a long result is cut.
const MAX_SESSIONS = 20;
const MAX_WORKOUTS = 10;
const MAX_EXERCISES = 6;
const MAX_PLANS = 10;
const MAX_CHANGES = 10;
const MAX_REASON_LENGTH = 300;

const MAX_SEARCH_LENGTH = 300;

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

const CHANGE_TOOL = "propose_plan_change";
const NEW_PLAN_TOOL = "propose_new_plan";
// The tools that leave something for the user to decide on.
export const PROPOSAL_TOOLS = [CHANGE_TOOL, NEW_PLAN_TOOL];

// What the model sees. It chooses a tool by its description, so the wording matters.
const TOOLS = [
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
    name: CHANGE_TOOL,
    // The owner's rule: a proposal only on an explicit request, not when the user wants an opinion.
    description: `Proposes changes to one of the user's plans: new sets for an exercise in it (other weights or reps, more sets or fewer sets), another exercise instead of it (replaceWith), one more exercise in a day (additions), or taking an exercise out (removals). It does not change the plan: the user sees the proposal and approves or rejects it. Use it only when the user explicitly tells you to change their plan, such as "raise my bench press" "replace the bench press", "add curls" or "remove the curls". Never use it for a question or an opinion, such as "should I raise my bench press?". Call get_plans first, for the ids and the current sets. If the user wants to replace or add an exercise and does not say which one, or which day, do not ask: choose one yourself, and say in the answer what you chose. The user can reject it. The exercise that you change, replace or remove must be the one the user means. If they name one that is in no plan ("replace the squat", "a hack squat instead of the squat", and there is no squat), propose nothing: do not change another exercise, do not add one, and say that it is not in the plan. The new exercise does not have to be in the plan. Before replacing or adding an exercise, also read get_exercise_history for the new one and get_profile, both in one request, and base its weight on what was logged, or on similar exercises and the profile if nothing was. Put all the changes in one request. It cannot add days.`,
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
                  "With replaceWith: true only if the user named the new exercise, false if you chose it.",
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

const newPlanTool = {
  type: "function" as const,
  name: NEW_PLAN_TOOL,
  description: `Proposes a whole new training plan. It creates nothing: the user sees the plan and approves or rejects it. Use it only when the user asks you to build a plan or program, or to correct the new plan that is waiting for approval. To change a plan that already exists use ${CHANGE_TOOL}. You must know three things from the user: how many days a week, the goal (such as strength or muscle size), and the equipment they have. If any is missing in the conversation, do not call this tool yet: ask for all the missing ones in one short message. Do not ask about experience, body weight or working weights, which you read yourself. Before proposing, call get_plans, get_recent_workouts and get_profile, all three in one request. Then write a complete plan: usually 4 to 7 exercises a day, the big lifts first, and every main muscle trained over the week unless the user wants otherwise. To correct the waiting plan, take it from waitingNewPlan in get_plans and send all of it again, with only what the user asked for changed.`,
  parameters: {
    type: "object",
    properties: {
      name: { type: "string", description: 'A short name for the plan, such as "Upper / Lower".' },
      days: {
        type: "array",
        minItems: 1,
        maxItems: MAX_PLAN_DAYS,
        items: {
          type: "object",
          properties: {
            name: { type: "string", description: 'A short name, such as "Upper A".' },
            exercises: {
              type: "array",
              minItems: 1,
              maxItems: MAX_EXERCISES_PER_DAY,
              items: {
                type: "object",
                properties: {
                  exercise: { type: "string", enum: slugs },
                  // One weight and one number of reps for all the sets. A list of sets, as in a change, would
                  // almost double the length of the request.
                  sets: { type: "integer", description: "How many sets." },
                  reps: { type: "integer", description: "In every set." },
                  weight: {
                    type: "number",
                    description:
                      "In kg, in every set. If the user logged the exercise, not more than what they recently lifted for this many reps in every set. If they never logged it, a careful estimate from similar ones and the profile. For a dumbbell exercise, the weight of one dumbbell. For a bodyweight exercise only the added weight, or 0.",
                  },
                },
                required: ["exercise", "sets", "reps", "weight"],
              },
            },
          },
          required: ["name", "exercises"],
        },
      },
      equipment: {
        type: "array",
        items: { type: "string", enum: EQUIPMENT },
        description:
          "All the kinds of equipment the user has, by what they said. A full gym has all of them. The plan can use only these.",
      },
      reason: {
        type: "string",
        description: "Why this plan fits the user, in one or two short sentences, in the language of the user's question.",
      },
    },
    required: ["equipment", "name", "days", "reason"],
  },
};

// What the documents in server/knowledge/ are about. The model sees it, so that it does not spend a call on a search that
// cannot find anything. Update it with every new document.
const KNOWLEDGE_TOPICS = [
  "training volume: how many sets, for muscle or for strength, a week or a workout, how to count and split them, the minimum, maintaining, and when to add or remove sets",
  "supplements: which are worth it, how much and when to take, side effects and safety, of creatine, caffeine, protein powder, beta-alanine, citrulline, BCAA, EAA, pre-workout, HMB, testosterone boosters, glutamine, magnesium, omega-3, curcumin, vitamin D, ashwagandha, collagen, tart cherry and any other supplement",
  "how to do every exercise in the library, of all the muscle groups: setup, movement, common mistakes, safety, grip or foot position, making it easier or harder, and which of two similar exercises to choose",
  "pain in training: what to do when an exercise hurts, and which exercise to do instead, for pain in the shoulder, the elbow, the wrist, the lower back or the knee, how to come back to an exercise that hurt, and when to see a doctor",
  "progression and plateaus: adding weight or reps, when to raise the weight and by how much, percentages or reps in reserve, how fast to expect progress, a bad day or a real plateau, what to do when a lift is stuck, a week off, progress in a calorie deficit, and coming back after a break",
  "nutrition: calories to maintain weight, calories for a bulk, how fast to gain weight, calories for a cut, how fast to lose fat, building muscle and losing fat together, protein a day, protein in a cut, protein in one meal, protein timing, carbs, fat and macros, what to eat before a workout, training fasted, vegan diets, keto, intermittent fasting, diet breaks, a weight that does not go down, hunger and food choice, water, alcohol, and eating too little",
].join("; and ");

const KNOWLEDGE_TOOL = "search_knowledge";
const knowledgeTool = {
  type: "function" as const,
  name: KNOWLEDGE_TOOL,
  // "In the same request": a question has only four calls.
  description: `Searches the app's own documents, which are based on published studies, and returns the sections that are closest to the question. They cover only: ${KNOWLEDGE_TOPICS}. Use it before you answer any question about these, also when it is about the user's own training, and then ask for it in the same request as the other tools you need, not after them. Do not use it for other topics, or to change or build a plan.`,
  parameters: {
    type: "object",
    properties: {
      question: {
        type: "string",
        description:
          "What to look for, as one full question that can be understood without the conversation, in any language.",
      },
    },
    required: ["question"],
  },
};

// Everything the model is offered.
export const coachTools = ({ memory, findKnowledge }: CoachData) => [
  ...TOOLS,
  newPlanTool,
  ...(findKnowledge ? [knowledgeTool] : []),
  ...(memory ? memoryTools : []),
];

// What a tool may need to know about the question itself.
export interface QuestionContext {
  // The user's new message.
  question: string;
  // The memory as the model was shown it, in the same order.
  memories: Memory[];
  // What the coach saved and forgot in this question so far. The caller saves it with the answer.
  memoryChanges: MemoryChanges;
  // See checkMemoryRequest.
  refusedKinds: Set<MemoryKind>;
}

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
  context: QuestionContext,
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
    case CHANGE_TOOL:
      return proposePlanChange(args, data);
    case NEW_PLAN_TOOL:
      return proposeNewPlan(args, data);
    case KNOWLEDGE_TOOL:
      return readKnowledge(args, data);
    case MEMORY_TOOL:
    case FORGET_TOOL:
      return changeMemory(args, data, context);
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
const seedBySlug = new Map(exerciseSeeds.map((seed) => [seed.slug, seed]));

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
  const waiting = await data.newPlans.getWaiting();
  // The total tells the model when some plans were cut.
  return success({
    totalPlans: all.length,
    plans,
    ...(waiting && {
      waitingNewPlan: describeNewPlan(waiting),
      // Reading the history and then the profile left no call for the correction itself.
      toCorrectWaitingNewPlan: `Call ${NEW_PLAN_TOOL} right away. Only if you add an exercise, first call get_exercise_history for it, and nothing else.`,
    }),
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

const searchArgs = z.object({ question: z.string().trim().min(1).max(MAX_SEARCH_LENGTH) });

async function readKnowledge(args: Record<string, unknown>, data: CoachData): Promise<ToolResult> {
  if (!data.findKnowledge) return failure("There are no documents to search");
  const parsed = searchArgs.safeParse(args);
  if (!parsed.success) return failure(`Send one question of up to ${MAX_SEARCH_LENGTH} characters`);

  let sections: FoundSection[];
  try {
    sections = await data.findKnowledge(parsed.data.question);
  } catch (error) {
    // Unlike the user's data, the coach can answer without it, so a failed search does not lose the answer.
    console.error("Searching the knowledge documents failed", error instanceof Error ? error.message : error);
    return failure("The search does not work now. Answer from general knowledge.");
  }
  if (sections.length === 0) {
    return success({ sections, note: "No document answers this. Answer from general knowledge." });
  }
  return success({
    // Without the sources: they are for whoever writes and checks the documents, and the user does not see them.
    sections: sections.map(({ heading, content }) => {
      // The documents mark our own advice in this way. It is sent apart from the findings, so that the model does
      // not present it as something that studies found.
      const [findings = "", ...advice] = content.split("In practice: ");
      return {
        heading,
        findings: findings.trim(),
        ...(advice.length > 0 && { ownAdviceNotFromStudies: advice.join(" ").trim() }),
      };
    }),
    // The closest sections are not always an answer, and their similarity does not tell.
    note: "These are the closest sections, and some may not answer the question. Use only those that do.",
  });
}

function changeMemory(
  args: Record<string, unknown>,
  data: CoachData,
  { question, memories, memoryChanges, refusedKinds }: QuestionContext,
): ToolResult {
  if (!data.memory) return failure("There is no memory");
  const checked = checkMemoryRequest(args, question, memories, memoryChanges, refusedKinds);
  if ("error" in checked) return failure(checked.error);
  const { saved, forgotten, refused } = checked;
  if (saved.length + forgotten === 0) {
    return failure(refused.map(({ fact, reason }) => `"${fact}": ${reason}`).join(". "));
  }
  return success({
    saved,
    forgotten,
    ...(refused.length > 0 && { refused }),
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
    failure(
      `No exercise "${name}" with the id ${id}. Take both from get_plans. If it is not there, propose nothing and tell the user that it is not in the plan`,
    );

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

// The rules of the plan editor again (planInputSchema), for the shorter form that the model writes.
const newPlanArgs = z.object({
  equipment: z.array(z.enum(EQUIPMENT)).min(1),
  name: z.string().trim().min(1).max(80),
  days: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(50),
        exercises: z
          .array(
            z.object({
              exercise: z.enum(slugs),
              sets: z.number().int().min(1).max(MAX_SETS_PER_PLANNED_EXERCISE),
              reps: plannedSetInputSchema.shape.reps,
              weight: plannedSetInputSchema.shape.weight,
            }),
          )
          .min(1)
          .max(MAX_EXERCISES_PER_DAY),
      }),
    )
    .min(1)
    .max(MAX_PLAN_DAYS),
  reason: z.string().trim().max(MAX_REASON_LENGTH).default(""),
});

// Checks a whole new plan and saves it for the user to decide.
async function proposeNewPlan(args: Record<string, unknown>, data: CoachData): Promise<ToolResult> {
  const parsed = newPlanArgs.safeParse(args);
  if (!parsed.success) return failure(`Invalid request. ${z.prettifyError(parsed.error)}`);
  const { equipment, name, days, reason } = parsed.data;

  // Everything wrong in one reply, because every new try costs a model call.
  const problems = days.flatMap((day) =>
    day.exercises.flatMap(({ exercise: slug, weight }, index) => {
      const seed = seedBySlug.get(slug)!;
      return [
        ...(requiresWeight(seed.equipment) && !weight ? [needsWeight(seed.name)] : []),
        // The model once put a cable exercise in a plan for a home gym.
        ...(equipment.includes(seed.equipment)
          ? []
          : [`${seed.name} needs ${seed.equipment}, which the user does not have`]),
        ...(day.exercises.findIndex((other) => other.exercise === slug) < index
          ? [`${seed.name} is twice in ${day.name}`]
          : []),
      ];
    }),
  );
  if (problems.length > 0) return failure(problems.join(". "));

  const { bodyWeight } = await data.getProfile();
  const plan: ProposedPlan = {
    name,
    reason,
    days: await Promise.all(
      days.map(async (day) => ({
        name: day.name,
        exercises: await Promise.all(
          day.exercises.map(async ({ exercise: slug, sets, reps, weight }) => {
            const seed = seedBySlug.get(slug)!;
            const planned = toPlannedSets(Array.from({ length: sets }, () => ({ weight, reps })));
            const history = await data.getExerciseHistory(slug);
            return {
              exerciseId: await data.getExerciseId(slug),
              exerciseName: seed.name,
              equipment: seed.equipment,
              sets: planned,
              weightIsEstimate: isEstimate(planned, history),
              heavierThan: findHeavierThan(planned, history, seed.equipment, bodyWeight),
            };
          }),
        ),
      })),
    ),
  };
  const earlier = await data.newPlans.getWaiting();
  const { replacedEarlier } = await data.newPlans.save(plan);
  const all = plan.days.flatMap((day) => day.exercises);
  const estimates = all.filter((exercise) => exercise.weightIsEstimate);
  const heavy = new Set(all.flatMap((exercise) => (exercise.heavierThan ? [exercise.exerciseName] : [])));
  return success({
    status: "Waiting for the user's approval. The plan was not created yet.",
    replacedAnEarlierNewPlan: replacedEarlier,
    // A correction writes the whole plan again, and the model may change more than it was asked to. Compared
    // here, because it does not say so by itself.
    ...(earlier && {
      differencesFromTheEarlierOne: comparePlans(earlier, plan),
      ifYouChangedMoreThanTheUserAsked: "Say in the answer what else is different.",
    }),
    // The card shows them all, so the answer should not repeat a long list.
    tellTheUser: `The whole plan is shown below your answer, so do not list its exercises.${estimates.length > 0 ? ` ${estimates.length} weights are estimates, because those exercises were never logged: say that they should be checked.` : ""}`,
    // Not refused: another try costs a model call, and the user decides (the card warns too).
    ...(heavy.size > 0 && {
      harderThanTheUserDidLately: [...heavy],
      sayAboutThem: "Name these exercises, say that the weight may be too heavy, and that you can lower it.",
    }),
  });
}

// A new plan in the form the model writes it, so that it can send it again with a correction.
const describeNewPlan = ({ name, days }: ProposedPlan) => ({
  name,
  days: days.map((day) => ({
    name: day.name,
    exercises: day.exercises.map(({ exerciseName, sets }) => ({
      exercise: seedByName.get(exerciseName)?.slug,
      sets: sets.length,
      reps: sets[0]?.reps,
      weight: sets[0]?.weight ?? 0,
    })),
  })),
});

// What is only in one of two new plans, such as "Lower A: Leg Press, 3 sets of 160 kg x 10".
function comparePlans(before: ProposedPlan, after: ProposedPlan) {
  const lines = (plan: ProposedPlan) =>
    plan.days.flatMap((day) =>
      day.exercises.map(
        ({ exerciseName, equipment, sets }) =>
          `${day.name}: ${exerciseName}, ${sets.length} sets of ${sets[0] ? describeSet(sets[0], equipment) : ""}`,
      ),
    );
  const [old, now] = [lines(before), lines(after)];
  return {
    removed: old.filter((line) => !now.includes(line)),
    added: now.filter((line) => !old.includes(line)),
  };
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
    weightIsEstimate: isEstimate(after, history),
  };
}

const isEstimate = (sets: PlannedSetInput[], history: ExerciseSession[]) =>
  history.length === 0 && sets.some((set) => set.weight !== null);

// How many of the last workouts of an exercise show what the user can do now.
const RECENT_SESSIONS = 5;
// An estimated 1RM is rough, so a tiny difference is not a warning.
const HEAVY_MARGIN = 1.02;

// The sets of the best recent workout, if the planned ones are harder than it, or null. Weights with
// different reps are compared by the estimated 1RM (Epley), as on the progress chart. A workout counts by the
// weakest of its best sets, as many as planned: 90 kg x 5, 4, 3 does not show that 3 sets of 5 are possible.
// Only the best ones, so that a logged warm-up does not count against the user.
export function findHeavierThan(
  planned: PlannedSetInput[],
  history: ExerciseSession[],
  equipment: Equipment,
  bodyWeight: number | null,
): PlannedSetInput[] | null {
  // Without the body weight, the load of a bodyweight exercise is unknown.
  if (equipment === "bodyweight" && bodyWeight === null) return null;
  const body = equipment === "bodyweight" ? bodyWeight! : 0;
  const oneRepMax = ({ weight, reps }: PlannedSetInput) => (body + (weight ?? 0)) * (1 + reps / 30);
  const weakest = (sets: PlannedSetInput[]) => Math.min(...sets.map(oneRepMax));

  const recent = history
    .slice(-RECENT_SESSIONS)
    .map(({ sets }) =>
      sets.toSorted((a, b) => oneRepMax(b) - oneRepMax(a)).slice(0, planned.length),
    )
    .filter((sets) => sets.length > 0);
  if (recent.length === 0) return null;
  const best = recent.reduce((a, b) => (weakest(b) >= weakest(a) ? b : a));
  return weakest(planned) > weakest(best) * HEAVY_MARGIN
    ? best.map(({ weight, reps }) => ({ weight: weight || null, reps }))
    : null;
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
