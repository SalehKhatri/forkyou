CREATE TABLE "friend_blocks" (
	"blocker_id" uuid NOT NULL,
	"blocked_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "friend_blocks_blocker_id_blocked_id_pk" PRIMARY KEY("blocker_id","blocked_id"),
	CONSTRAINT "friend_blocks_not_self" CHECK ("friend_blocks"."blocker_id" <> "friend_blocks"."blocked_id")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "friend_link_hash" text;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "friend_link_created_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "friend_blocks" ADD CONSTRAINT "friend_blocks_blocker_id_users_id_fk" FOREIGN KEY ("blocker_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friend_blocks" ADD CONSTRAINT "friend_blocks_blocked_id_users_id_fk" FOREIGN KEY ("blocked_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "friend_blocks_blocked_idx" ON "friend_blocks" USING btree ("blocked_id");--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_friend_link_hash_unique" UNIQUE("friend_link_hash");