ALTER TABLE "plan_proposals" ALTER COLUMN "plan_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_proposals" ALTER COLUMN "plan_updated_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_proposals" ALTER COLUMN "changes" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "plan_proposals" ADD COLUMN "new_plan" jsonb;--> statement-breakpoint
CREATE UNIQUE INDEX "plan_proposals_one_pending_new_plan" ON "plan_proposals" USING btree ("user_id") WHERE "plan_proposals"."status" = 'pending' and "plan_proposals"."new_plan" is not null;--> statement-breakpoint
ALTER TABLE "plan_proposals" ADD CONSTRAINT "plan_proposals_one_kind" CHECK (("plan_proposals"."changes" is not null and "plan_proposals"."plan_id" is not null and "plan_proposals"."plan_updated_at" is not null and "plan_proposals"."new_plan" is null)
        or ("plan_proposals"."new_plan" is not null and "plan_proposals"."changes" is null and "plan_proposals"."plan_updated_at" is null and ("plan_proposals"."plan_id" is not null) = ("plan_proposals"."status" = 'approved')));