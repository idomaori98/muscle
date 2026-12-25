ALTER TABLE "planned_exercises" DROP CONSTRAINT "planned_exercises_sets_positive";--> statement-breakpoint
ALTER TABLE "planned_exercises" DROP CONSTRAINT "planned_exercises_rep_range";--> statement-breakpoint
ALTER TABLE "planned_exercises" DROP COLUMN "sets";--> statement-breakpoint
ALTER TABLE "planned_exercises" DROP COLUMN "rep_min";--> statement-breakpoint
ALTER TABLE "planned_exercises" DROP COLUMN "rep_max";--> statement-breakpoint
ALTER TABLE "planned_exercises" DROP COLUMN "working_weight";--> statement-breakpoint
ALTER TABLE "planned_exercises" DROP COLUMN "weight_step";