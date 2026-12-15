ALTER TABLE "file" ADD COLUMN "starred_at" timestamp;--> statement-breakpoint
CREATE INDEX "file_userId_starredAt_idx" ON "file" USING btree ("user_id","starred_at");