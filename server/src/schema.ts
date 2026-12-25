import type { Equipment, Muscle } from "@training/shared";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  check,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// The owner of every per-user row. Before sign-up exists (A5) there is one fixed row,
// created by the seed. In A5 this table gets email and password columns, and no
// plan row needs to change, because they already point here.
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
  // The plan that "today's workout" follows. One column holds one value, so a user can
  // never have two active plans. Null when none is chosen; deleting the plan resets it.
  // The foreign key only checks that the plan exists, so the server must check that it
  // belongs to this user. `AnyPgColumn` is needed because users and plans point at each other.
  activePlanId: uuid("active_plan_id").references((): AnyPgColumn => plans.id, {
    onDelete: "set null",
  }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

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

// A training plan. Deleting a user deletes their plans (and, below, everything in them).
export const plans = pgTable("plans", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// A training day inside a plan ("Push", "Legs"). `position` is the order within the plan.
// It is not unique-constrained, so reordering can update rows one by one without clashes.
export const planDays = pgTable("plan_days", {
  id: uuid("id").primaryKey().defaultRandom(),
  // Repeated from the plan on purpose: every per-user row carries its owner, which keeps
  // "this user's rows" queries simple and eases offline sync (C1) later.
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  planId: uuid("plan_id")
    .notNull()
    .references(() => plans.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  position: integer("position").notNull(),
});

// One exercise in a day, with its progression settings. Workout sets (A2) will point to
// `exercises` directly, not here, so deleting a plan never erases workout history.
export const plannedExercises = pgTable(
  "planned_exercises",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    planDayId: uuid("plan_day_id")
      .notNull()
      .references(() => planDays.id, { onDelete: "cascade" }),
    // RESTRICT: an exercise that is used in a plan cannot be deleted from the library.
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "restrict" }),
    position: integer("position").notNull(),
    sets: integer("sets").notNull(),
    repMin: integer("rep_min").notNull(),
    repMax: integer("rep_max").notNull(),
    // Null until the first workout, when the user enters a starting weight.
    // `numeric` is exact (no float errors); Drizzle returns it as a string.
    workingWeight: numeric("working_weight", { precision: 6, scale: 2 }),
    weightStep: numeric("weight_step", { precision: 5, scale: 2 }).notNull().default("2.5"),
  },
  (t) => [
    check("planned_exercises_sets_positive", sql`${t.sets} > 0`),
    check("planned_exercises_rep_range", sql`${t.repMin} > 0 AND ${t.repMin} <= ${t.repMax}`),
  ],
);
