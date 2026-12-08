CREATE TABLE "user_badges" (
	"user_id" uuid NOT NULL,
	"badge" text NOT NULL,
	"tier" integer NOT NULL,
	"earned_at" timestamp with time zone NOT NULL,
	"seen_at" timestamp with time zone,
	CONSTRAINT "user_badges_user_id_badge_tier_pk" PRIMARY KEY("user_id","badge","tier"),
	CONSTRAINT "user_badges_tier_positive" CHECK ("user_badges"."tier" > 0)
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "show_moment_badges" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "user_badges" ADD CONSTRAINT "user_badges_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;