import type { Equipment, Muscle } from "@training/shared";
import { sql } from "drizzle-orm";
import { pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

// The shared exercise library: one catalog for all users. Plans reference it.
export const exercises = pgTable("exercises", {
  id: uuid("id").primaryKey().defaultRandom(),
  // A stable, readable key such as "barbell-bench-press". The seed upserts by it,
  // so re-running the seed never duplicates rows or changes existing ids.
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  // Valid values are listed in shared/ (MUSCLES, EQUIPMENT) and enforced by the server.
  // `$type` only tells TypeScript the type; the database column is still plain text.
  primaryMuscle: text("primary_muscle").$type<Muscle>().notNull(),
  secondaryMuscles: text("secondary_muscles")
    .array()
    .$type<Muscle[]>()
    .notNull()
    .default(sql`'{}'::text[]`),
  equipment: text("equipment").$type<Equipment>().notNull(),
  // Paths of the exercise photos, relative to the client site (for example
  // "exercise-images/pull-up/0.jpg"). Empty when the exercise has no photo.
  images: text("images")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
