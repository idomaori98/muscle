import { readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { sql } from "drizzle-orm";
import { db } from "../db.js";
import { DEFAULT_USER_ID } from "../default-user.js";
import { exercises, users } from "../schema.js";
import { exerciseSeeds } from "./exercises.js";

// The photos live in the client's public folder, one folder per exercise slug.
const imagesRoot = fileURLToPath(
  new URL("../../../client/public/exercise-images/", import.meta.url),
);

// The folder is the source of truth: an exercise has the photos that exist on disk.
// Sorted, so 0.jpg (start position) comes before 1.jpg (end position).
function imagesFor(slug: string): string[] {
  try {
    return readdirSync(`${imagesRoot}${slug}`)
      .filter((file) => file.endsWith(".jpg"))
      .sort()
      .map((file) => `exercise-images/${slug}/${file}`);
  } catch {
    return [];
  }
}

const rows = exerciseSeeds.map((seed) => ({ ...seed, images: imagesFor(seed.slug) }));

// Upsert by slug: new exercises are inserted, existing ones are updated in place
// (keeping their id), so running this again is always safe.
await db
  .insert(exercises)
  .values(rows)
  .onConflictDoUpdate({
    target: exercises.slug,
    set: {
      name: sql`excluded.name`,
      primaryMuscle: sql`excluded.primary_muscle`,
      secondaryMuscles: sql`excluded.secondary_muscles`,
      equipment: sql`excluded.equipment`,
      images: sql`excluded.images`,
    },
  });

const withImages = rows.filter((row) => row.images.length > 0).length;
console.log(`Seeded ${rows.length} exercises, ${withImages} with images.`);

// The fixed user that owns all plans until sign-up exists. Re-running does nothing.
await db.insert(users).values({ id: DEFAULT_USER_ID }).onConflictDoNothing();
console.log("Ensured the default user.");

// Close the connection pool, otherwise the script would never exit.
await db.$client.end();
