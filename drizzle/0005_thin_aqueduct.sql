ALTER TABLE "file" ADD COLUMN "share_token" text;--> statement-breakpoint
ALTER TABLE "file" ADD COLUMN "share_expires_at" timestamp;--> statement-breakpoint
ALTER TABLE "file" ADD CONSTRAINT "file_share_token_unique" UNIQUE("share_token");