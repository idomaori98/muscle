import type { Equipment, Muscle } from "@training/shared";
import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

// The owner of every per-user row. Before sign-up exists (A5) there is one fixed row,
// created by the seed. In A5 this table gets email and password columns, and no
// plan row needs to change, because they already point here.
export const users = pgTable("users", {
  id: uuid("id").primaryKey().defaultRandom(),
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

// One exercise in a day. Its sets are in `planned_sets`. Workout sets (A2) will point to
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
    // Replaced by `planned_sets` (migration 0006), together with `working_weight` and
    // `weight_step`. They stay until no live code reads them, and are then dropped.
    sets: integer("sets"),
    repMin: integer("rep_min"),
    repMax: integer("rep_max"),
    // `numeric` is exact (no float errors); Drizzle returns it as a string.
    workingWeight: numeric("working_weight", { precision: 6, scale: 2 }),
    weightStep: numeric("weight_step", { precision: 5, scale: 2 }).notNull().default("2.5"),
  },
  (t) => [
    check("planned_exercises_sets_positive", sql`${t.sets} > 0`),
    check("planned_exercises_rep_range", sql`${t.repMin} > 0 AND ${t.repMin} <= ${t.repMax}`),
  ],
);

// One set as planned: how many reps with how much weight.
export const plannedSets = pgTable(
  "planned_sets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    plannedExerciseId: uuid("planned_exercise_id")
      .notNull()
      .references(() => plannedExercises.id, { onDelete: "cascade" }),
    setNumber: integer("set_number").notNull(),
    reps: integer("reps").notNull(),
    // Null means no added weight, allowed only for a bodyweight exercise (the API checks).
    weight: numeric("weight", { precision: 6, scale: 2 }),
  },
  (t) => [
    check("planned_sets_set_number_positive", sql`${t.setNumber} > 0`),
    check("planned_sets_reps_positive", sql`${t.reps} > 0`),
    check("planned_sets_weight_not_negative", sql`${t.weight} >= 0`),
    // No duplicate sets. Its index also serves "all sets of this exercise".
    unique("planned_sets_place").on(t.plannedExerciseId, t.setNumber),
  ],
);

// A finished workout. It is written once, when the user taps Finish; until then it lives
// only on the phone, so every row here is complete.
export const workouts = pgTable("workouts", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  // Null once the plan is deleted. The names are copies, so the history stays readable
  // after the plan is renamed, edited or deleted. There is no link to `plan_days`, because
  // saving a plan gives its days new ids.
  planId: uuid("plan_id").references(() => plans.id, { onDelete: "set null" }),
  planName: text("plan_name").notNull(),
  dayName: text("day_name").notNull(),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
  finishedAt: timestamp("finished_at", { withTimezone: true }).notNull(),
  // The answer to the question after Finish. False (a weak day) keeps the workout in the
  // history, but the next workout shows the numbers from before it.
  useNextTime: boolean("use_next_time").notNull().default(true),
});

// One set that was actually done. It points to the library exercise and not to the plan,
// so "last time" works across plans and deleting a plan never erases history.
export const workoutSets = pgTable(
  "workout_sets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    workoutId: uuid("workout_id")
      .notNull()
      .references(() => workouts.id, { onDelete: "cascade" }),
    exerciseId: uuid("exercise_id")
      .notNull()
      .references(() => exercises.id, { onDelete: "restrict" }),
    // The exercise's place in the workout. It also tells apart the same exercise done twice.
    exercisePosition: integer("exercise_position").notNull(),
    setNumber: integer("set_number").notNull(),
    // 0 means no added weight, as in a bodyweight pull-up.
    weight: numeric("weight", { precision: 6, scale: 2 }).notNull(),
    reps: integer("reps").notNull(),
  },
  (t) => [
    check("workout_sets_set_number_positive", sql`${t.setNumber} > 0`),
    check("workout_sets_weight_not_negative", sql`${t.weight} >= 0`),
    check("workout_sets_reps_positive", sql`${t.reps} > 0`),
    // No duplicate sets. Its index also serves "all sets of this workout".
    unique("workout_sets_place").on(t.workoutId, t.exercisePosition, t.setNumber),
    // For "the last time this user did this exercise".
    index("workout_sets_user_exercise").on(t.userId, t.exerciseId),
  ],
);
