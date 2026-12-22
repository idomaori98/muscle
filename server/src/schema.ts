import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// The shared exercise library: one catalog for all users. Plans reference it.
export const exercises = pgTable("exercises", {
  id: uuid("id").primaryKey().defaultRandom(),
  // A stable, readable key such as "barbell-bench-press". The seed upserts by it,
  // so re-running the seed never duplicates rows or changes existing ids.
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  // Valid values are listed in exercise-options.ts and enforced by the server.
  primaryMuscle: text("primary_muscle").notNull(),
  secondaryMuscles: text("secondary_muscles")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  equipment: text("equipment").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
