CREATE TABLE "coach_memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"fact" text NOT NULL,
	"turn_id" uuid,
	"replaces_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"ended_at" timestamp with time zone,
	"ended_turn_id" uuid
);
--> statement-breakpoint
ALTER TABLE "coach_memories" ADD CONSTRAINT "coach_memories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coach_memories" ADD CONSTRAINT "coach_memories_turn_id_coach_turns_id_fk" FOREIGN KEY ("turn_id") REFERENCES "public"."coach_turns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coach_memories" ADD CONSTRAINT "coach_memories_replaces_id_coach_memories_id_fk" FOREIGN KEY ("replaces_id") REFERENCES "public"."coach_memories"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "coach_memories" ADD CONSTRAINT "coach_memories_ended_turn_id_coach_turns_id_fk" FOREIGN KEY ("ended_turn_id") REFERENCES "public"."coach_turns"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "coach_memories_current" ON "coach_memories" USING btree ("user_id","created_at") WHERE "coach_memories"."ended_at" is null;