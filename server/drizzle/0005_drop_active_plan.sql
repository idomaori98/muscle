ALTER TABLE "users" DROP CONSTRAINT "users_active_plan_id_plans_id_fk";
--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "active_plan_id";