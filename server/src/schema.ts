import type { Equipment, Experience, Muscle, PlanChange, ProposedPlan } from "@training/shared";
import { sql } from "drizzle-orm";
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { MemoryKind } from "./coach-memory.js";

// The owner of every per-user row. The first row is the fixed default user, created by the
// seed before sign-up existed (A5). It is the owner's account, after getting an email and
// a password, so no plan or workout row has to change.
export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Both are null only for the default user, until it becomes a real account.
    email: text("email").unique(),
    // The result of hashing the password, never the password itself.
    passwordHash: text("password_hash"),
    // The profile. Null means the user did not say. Only the current body weight is kept.
    bodyWeight: numeric("body_weight", { precision: 5, scale: 2 }),
    heightCm: integer("height_cm"),
    // Valid values are in shared/ (EXPERIENCE_LEVELS) and enforced by the server.
    experience: text("experience").$type<Experience>(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // Without this, "Dana@x.com" and "dana@x.com" would be two accounts.
    check("users_email_lowercase", sql`${t.email} = lower(${t.email})`),
    check("users_body_weight_positive", sql`${t.bodyWeight} > 0`),
    check("users_height_positive", sql`${t.heightCm} > 0`),
  ],
);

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
  },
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

// How many questions a user asked the coach on one day, for the daily limit. One row per user
// per day, and no question text. A new day is a new row, so nothing has to be reset at midnight.
export const coachUsage = pgTable(
  "coach_usage",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // The day in UTC.
    day: date("day").notNull(),
    questions: integer("questions").notNull(),
  },
  (t) => [
    // The user and the day together are the key, so there cannot be two counters for one day.
    primaryKey({ columns: [t.userId, t.day] }),
    check("coach_usage_questions_positive", sql`${t.questions} > 0`),
  ],
);

// `outdated`: the plan was edited after the proposal was made, or a newer proposal replaced it.
export type ProposalStatus = "pending" | "approved" | "rejected" | "outdated";

// What the coach proposed: changes to a plan, or a whole new plan. A row here changes nothing by itself: the
// plan is written only when the user approves. Decided proposals stay, as a history of what was refused.
export const planProposals = pgTable(
  "plan_proposals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // A proposal means nothing without its plan, so it is deleted with it. For a new plan it is empty until
    // the approval, and then it is the plan that was created.
    planId: uuid("plan_id").references(() => plans.id, { onDelete: "cascade" }),
    // The plan's `updated_at` when the proposal was made. If the plan has another one by the time of
    // the approval, it was edited since, and the proposal may point to a day or exercise that moved.
    // Empty for a new plan.
    planUpdatedAt: timestamp("plan_updated_at", { withTimezone: true }),
    // JSON and not rows, unlike `planned_sets`: it is written once, always read whole, and each kind
    // of change has its own shape. The database cannot check it, so the server does.
    changes: jsonb("changes").$type<PlanChange[]>(),
    // The whole new plan, instead of changes. JSON for the same reasons.
    newPlan: jsonb("new_plan").$type<Omit<ProposedPlan, "reason">>(),
    // Why, in the coach's words. Shown on the card.
    reason: text("reason").notNull(),
    status: text("status").$type<ProposalStatus>().notNull().default("pending"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // When it stopped being pending.
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [
    check(
      "plan_proposals_status_known",
      sql`${t.status} in ('pending', 'approved', 'rejected', 'outdated')`,
    ),
    check(
      "plan_proposals_decided_at_matches_status",
      sql`(${t.status} = 'pending') = (${t.decidedAt} is null)`,
    ),
    // A row is of one kind only: changes to a plan that exists, or a new plan.
    check(
      "plan_proposals_one_kind",
      sql`(${t.changes} is not null and ${t.planId} is not null and ${t.planUpdatedAt} is not null and ${t.newPlan} is null)
        or (${t.newPlan} is not null and ${t.changes} is null and ${t.planUpdatedAt} is null and (${t.planId} is not null) = (${t.status} = 'approved'))`,
    ),
    // At most one waiting proposal for a plan. The index covers only the pending rows, so any
    // number of decided ones can stay.
    uniqueIndex("plan_proposals_one_pending").on(t.planId).where(sql`${t.status} = 'pending'`),
    // At most one waiting new plan for a user. The index above does not cover it, because its plan_id is
    // empty, and empty values are never equal.
    uniqueIndex("plan_proposals_one_pending_new_plan")
      .on(t.userId)
      .where(sql`${t.status} = 'pending' and ${t.newPlan} is not null`),
  ],
);

// A conversation with the coach. The current one has no `ended_at`. "New chat" only ends it, and the
// next question starts another, so there are no empty conversations.
export const coachConversations = pgTable(
  "coach_conversations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
  },
  (t) => [
    // At most one current conversation for a user, also when two questions are sent at once.
    uniqueIndex("coach_conversations_one_current").on(t.userId).where(sql`${t.endedAt} is null`),
  ],
);

// One question and the coach's answer to it. They are one row because they are saved together: a question
// that got no answer is not part of the conversation.
export const coachTurns = pgTable(
  "coach_turns",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    conversationId: uuid("conversation_id")
      .notNull()
      .references(() => coachConversations.id, { onDelete: "cascade" }),
    question: text("question").notNull(),
    answer: text("answer").notNull(),
    // The answer reached the length limit and stops in the middle.
    cut: boolean("cut").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // For "the last turns of this conversation".
    index("coach_turns_conversation").on(t.conversationId, t.createdAt),
  ],
);

// What the coach remembers about a user: one lasting fact that they said. The coach saves, replaces and removes
// facts by itself, so a fact that it ended stays here and the user can undo it. One that the user
// deletes is really deleted.
export const coachMemories = pgTable(
  "coach_memories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // The allowed values are in coach-memory.ts and are checked by the server, so a new kind needs no migration.
    kind: text("kind").$type<MemoryKind>().notNull(),
    fact: text("fact").notNull(),
    // The question in which the user said it. Empty if the conversation is deleted, because the fact outlives it.
    turnId: uuid("turn_id").references(() => coachTurns.id, { onDelete: "set null" }),
    // The older fact that this one replaced, for undo.
    replacesId: uuid("replaces_id").references((): AnyPgColumn => coachMemories.id, { onDelete: "set null" }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    // Empty while the coach remembers it. Otherwise when the coach replaced or removed it, and in which question.
    endedAt: timestamp("ended_at", { withTimezone: true }),
    endedTurnId: uuid("ended_turn_id").references(() => coachTurns.id, { onDelete: "set null" }),
  },
  (t) => [
    // For "everything the coach remembers now", which is read with every question.
    index("coach_memories_current").on(t.userId, t.createdAt).where(sql`${t.endedAt} is null`),
  ],
);
