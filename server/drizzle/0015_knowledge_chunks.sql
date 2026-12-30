-- Written by hand: Drizzle does not create extensions. pgvector adds the "vector" type, and Supabase keeps extensions in this schema.
CREATE SCHEMA IF NOT EXISTS "extensions";
--> statement-breakpoint
CREATE EXTENSION IF NOT EXISTS vector WITH SCHEMA "extensions";
--> statement-breakpoint
CREATE SCHEMA "knowledge";
--> statement-breakpoint
CREATE TABLE "knowledge"."chunks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"document" text NOT NULL,
	"heading" text NOT NULL,
	"content" text NOT NULL,
	"sources" jsonb NOT NULL,
	"embedding" vector(768) NOT NULL,
	"embedding_model" text NOT NULL,
	CONSTRAINT "chunks_document_heading" UNIQUE("document","heading")
);
