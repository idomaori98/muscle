// A made-up user for the terminal scripts, with plans, workouts and a profile. Gemini's free tier may use what it
// is sent, so no real data, and this way the answers can be compared between runs.
import type { ExerciseSession, Profile, ProposedPlan } from "@training/shared";
import type { Memory, MemoryChanges, MemoryStore } from "../coach-memory.js";
import type { CoachData } from "../coach-tools.js";
import type { NamedPlan } from "../plan-store.js";
import { exerciseSeeds } from "../seed/exercises.js";

// A workout this many days ago, with sets of [weight, reps].
function session(daysAgo: number, ...sets: [number, number][]): ExerciseSession {
  return {
    workoutId: `made-up-${daysAgo}`,
    finishedAt: new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString(),
    sets: sets.map(([weight, reps]) => ({ weight, reps })),
  };
}

// A bench press that improved and then got stuck at 90 kg, pull-ups that improve, and nothing
// logged for any other exercise.
const HISTORY: Record<string, ExerciseSession[]> = {
  "barbell-bench-press": [
    session(42, [80, 8], [80, 8], [80, 7]),
    session(35, [82.5, 8], [82.5, 7], [82.5, 7]),
    session(28, [87.5, 6], [87.5, 6], [87.5, 5]),
    session(21, [90, 5], [90, 5], [90, 4]),
    session(14, [90, 5], [90, 4], [90, 4]),
    session(7, [90, 5], [90, 4], [90, 3]),
  ],
  "pull-up": [
    session(20, [0, 10], [0, 8], [0, 7]),
    session(10, [5, 8], [5, 7], [5, 6]),
    session(3, [10, 7], [10, 6], [10, 5]),
  ],
};

// One planned exercise: the same weight and reps in every set.
function planned(slug: string, sets: number, weight: number | null, reps: number) {
  const { name, equipment } = exerciseSeeds.find((seed) => seed.slug === slug)!;
  return { name, equipment, sets: Array.from({ length: sets }, () => ({ weight, reps })) };
}

// Two plans. The workouts above belong to "My plan", whose bench press target (92.5 kg) is above what
// was done, so an answer that mixes up the plan and the workouts is easy to see.
const PLANS: NamedPlan[] = [
  {
    id: "made-up-1",
    updatedAt: new Date(),
    name: "Full body idea",
    lastWorkoutAt: null,
    days: [{ name: "Full body", exercises: [planned("barbell-bench-press", 2, 70, 10)] }],
  },
  {
    id: "made-up-2",
    updatedAt: new Date(),
    name: "My plan",
    lastWorkoutAt: HISTORY["pull-up"]!.at(-1)!.finishedAt,
    days: [
      { name: "Push", exercises: [planned("barbell-bench-press", 3, 92.5, 5)] },
      { name: "Pull", exercises: [planned("pull-up", 3, null, 10)] },
    ],
  },
];

const FULL_PROFILE: Profile = { bodyWeight: 82, heightCm: 178, experience: "3_to_5_years" };
const EMPTY_PROFILE: Profile = { bodyWeight: null, heightCm: null, experience: null };

// A memory that lives only while the script runs. The script applies the changes itself, after each answer.
export function madeUpMemory(start: Omit<Memory, "id">[] = []): MemoryStore & { apply(changes: MemoryChanges): void } {
  let nextId = 1;
  const withId = (memory: Omit<Memory, "id">): Memory => ({ id: `made-up-${nextId++}`, ...memory });
  let memories = start.map(withId);
  return {
    list: async () => memories,
    apply({ saved, forgottenIds }) {
      const gone = [...forgottenIds, ...saved.map((fact) => fact.replacesId)];
      const saidAt = new Date().toISOString();
      memories = [
        ...memories.filter(({ id }) => !gone.includes(id)),
        ...saved.map(({ kind, fact }) => withId({ kind, fact, saidAt })),
      ];
    },
  };
}

interface MadeUpOptions extends Pick<CoachData, "findKnowledge"> {
  emptyProfile?: boolean;
  memory?: MemoryStore;
}

export function madeUpUser({ emptyProfile = false, memory = madeUpMemory(), findKnowledge }: MadeUpOptions = {}): CoachData {
  // The new plan that waits, kept only while the script runs, so that a conversation can correct it.
  let waitingPlan: ProposedPlan | null = null;

  return {
    memory,
    findKnowledge,
    getProfile: async () => (emptyProfile ? EMPTY_PROFILE : FULL_PROFILE),
    getPlans: async () => PLANS,
    // Nothing is saved. The request itself is printed with the tools.
    saveProposal: async () => ({ replacedEarlier: false }),
    newPlans: {
      save: async (plan) => {
        const replacedEarlier = waitingPlan !== null;
        waitingPlan = plan;
        return { replacedEarlier };
      },
      getWaiting: async () => waitingPlan,
    },
    getExerciseId: async (slug) => `made-up-${slug}`,
    getExerciseHistory: async (slug) => HISTORY[slug] ?? [],
    // The same history, as workouts with one exercise each.
    getRecentWorkouts: async (limit) =>
      Object.entries(HISTORY)
        .flatMap(([slug, sessions]) => {
          const { name, equipment } = exerciseSeeds.find((seed) => seed.slug === slug)!;
          return sessions.map(({ finishedAt, sets }) => ({
            planName: "My plan",
            dayName: slug === "pull-up" ? "Pull" : "Push",
            finishedAt,
            exercises: [{ name, equipment, sets }],
          }));
        })
        .sort((a, b) => a.finishedAt.localeCompare(b.finishedAt))
        .slice(-limit),
  };
}
