// The coach's tools on the real database. Apart from coach-tools.ts, so that the terminal script
// can use the tools without a database.
import { eq } from "drizzle-orm";
import type { CoachData } from "./coach-tools.js";
import { db } from "./db.js";
import { findKnowledge } from "./knowledge-store.js";
import { listMemories } from "./memory-store.js";
import { getNamedPlans } from "./plan-store.js";
import { getProfile } from "./profile-store.js";
import { createNewPlanProposal, createProposal, getWaitingNewPlan } from "./proposal-store.js";
import { exercises } from "./schema.js";
import { getExerciseHistory, getRecentWorkouts } from "./workout-store.js";

// What the coach can read and propose for one user. The user id is fixed here, before the model is called, so
// nothing the model asks for can change it.
export function coachDataFor(userId: string): CoachData {
  return {
    getExerciseId,
    getExerciseHistory: async (slug) => getExerciseHistory(userId, await getExerciseId(slug)),
    getRecentWorkouts: (limit) => getRecentWorkouts(userId, limit),
    getPlans: () => getNamedPlans(userId),
    async getProfile() {
      const profile = await getProfile(userId);
      if (!profile) throw new Error("The user does not exist any more");
      return profile;
    },
    saveProposal: (proposal) => createProposal(userId, proposal),
    newPlans: {
      save: (plan) => createNewPlanProposal(userId, plan),
      getWaiting: async () => (await getWaitingNewPlan(userId))?.plan ?? null,
    },
    memory: { list: () => listMemories(userId) },
    // The same for every user.
    findKnowledge,
  };
}

async function getExerciseId(slug: string): Promise<string> {
  const [exercise] = await db
    .select({ id: exercises.id })
    .from(exercises)
    .where(eq(exercises.slug, slug));
  // The tools offer only exercises of the seed file, so this means the seed was not run. An
  // empty history would make the coach say that nothing was logged, which may be false.
  if (!exercise) throw new Error(`Exercise ${slug} is not in the database`);
  return exercise.id;
}
