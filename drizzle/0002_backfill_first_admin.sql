UPDATE "user"
SET "role" = 'admin'
WHERE "id" = (
  SELECT "id" FROM "user" ORDER BY "created_at" ASC LIMIT 1
)
AND NOT EXISTS (
  SELECT 1 FROM "user" WHERE "role" LIKE '%admin%'
);
