import { sql } from "drizzle-orm";
import { db } from "../db.js";
import { exercises } from "../schema.js";
import { exerciseSeeds } from "./exercises.js";

// Upsert by slug: new exercises are inserted, existing ones are updated in place
// (keeping their id), so running this again is always safe.
await db
  .insert(exercises)
  .values(exerciseSeeds)
  .onConflictDoUpdate({
    target: exercises.slug,
    set: {
      name: sql`excluded.name`,
      primaryMuscle: sql`excluded.primary_muscle`,
      secondaryMuscles: sql`excluded.secondary_muscles`,
      equipment: sql`excluded.equipment`,
    },
  });

console.log(`Seeded ${exerciseSeeds.length} exercises.`);

// Close the connection pool, otherwise the script would never exit.
await db.$client.end();
