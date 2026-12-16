CREATE TABLE "app_setting" (
	"id" integer PRIMARY KEY NOT NULL,
	"max_upload_size_bytes" bigint DEFAULT 1073741824 NOT NULL,
	"storage_capacity_bytes" bigint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
INSERT INTO "app_setting" ("id", "max_upload_size_bytes", "storage_capacity_bytes") VALUES (1, 1073741824, 0);
