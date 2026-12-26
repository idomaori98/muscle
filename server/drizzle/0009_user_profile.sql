ALTER TABLE "users" ADD COLUMN "body_weight" numeric(5, 2);--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "height_cm" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "experience" text;--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_body_weight_positive" CHECK ("users"."body_weight" > 0);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_height_positive" CHECK ("users"."height_cm" > 0);