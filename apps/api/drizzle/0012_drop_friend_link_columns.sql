ALTER TABLE "users" DROP CONSTRAINT "users_friend_link_hash_unique";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "friend_link_hash";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "friend_link_created_at";