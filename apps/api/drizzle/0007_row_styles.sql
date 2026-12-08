ALTER TABLE "users" ADD COLUMN "row_style" text DEFAULT 'plain' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "title" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "pinned_badges" text[] DEFAULT '{}'::text[] NOT NULL;