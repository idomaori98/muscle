CREATE TABLE "planned_sets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"planned_exercise_id" uuid NOT NULL,
	"set_number" integer NOT NULL,
	"reps" integer NOT NULL,
	"weight" numeric(6, 2),
	CONSTRAINT "planned_sets_place" UNIQUE("planned_exercise_id","set_number"),
	CONSTRAINT "planned_sets_set_number_positive" CHECK ("planned_sets"."set_number" > 0),
	CONSTRAINT "planned_sets_reps_positive" CHECK ("planned_sets"."reps" > 0),
	CONSTRAINT "planned_sets_weight_not_negative" CHECK ("planned_sets"."weight" >= 0)
);
--> statement-breakpoint
ALTER TABLE "planned_exercises" ALTER COLUMN "sets" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "planned_exercises" ALTER COLUMN "rep_min" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "planned_exercises" ALTER COLUMN "rep_max" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "planned_sets" ADD CONSTRAINT "planned_sets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planned_sets" ADD CONSTRAINT "planned_sets_planned_exercise_id_planned_exercises_id_fk" FOREIGN KEY ("planned_exercise_id") REFERENCES "public"."planned_exercises"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
-- Written by hand: give every existing planned exercise one row per set, with the low end
-- of its old rep range and its old working weight.
INSERT INTO "planned_sets" ("user_id", "planned_exercise_id", "set_number", "reps", "weight")
SELECT e."user_id", e."id", n, e."rep_min", e."working_weight"
FROM "planned_exercises" e CROSS JOIN LATERAL generate_series(1, e."sets") AS n;
