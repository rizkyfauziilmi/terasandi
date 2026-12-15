ALTER TABLE "file" ADD COLUMN "deleted_at" timestamp;--> statement-breakpoint
CREATE INDEX "file_userId_deletedAt_idx" ON "file" USING btree ("user_id","deleted_at");