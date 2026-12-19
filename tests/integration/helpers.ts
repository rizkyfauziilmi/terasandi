import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";

import { db } from "@/db";
import { file, folder, session, user } from "@/db/schema";
import { clearAppSettingsCache } from "@/lib/settings/app-settings";

// Each test starts from an empty schema so rows from another test cannot leak
// into assertions about scoping or trash state.
export async function resetDatabase() {
  await db.execute(sql`
    DO $$
    DECLARE table_name text;
    BEGIN
      FOR table_name IN
        SELECT tablename FROM pg_tables WHERE schemaname = 'public'
      LOOP
        EXECUTE format('TRUNCATE TABLE %I CASCADE', table_name);
      END LOOP;
    END $$;
  `);
  await clearAppSettingsCache();
}

export async function createUser(
  overrides: Partial<typeof user.$inferInsert> = {},
) {
  const [row] = await db
    .insert(user)
    .values({
      id: randomUUID(),
      name: "Test User",
      email: `${randomUUID()}@example.com`,
      ...overrides,
    })
    .returning();

  return row;
}

export async function createFolder(
  userId: string,
  values: Partial<typeof folder.$inferInsert> & { name: string },
) {
  const [row] = await db
    .insert(folder)
    .values({ id: randomUUID(), userId, ...values })
    .returning();

  return row;
}

export async function createFile(
  userId: string,
  values: Partial<typeof file.$inferInsert> & { name: string },
) {
  const [row] = await db
    .insert(file)
    .values({
      id: randomUUID(),
      userId,
      mimeType: "text/plain",
      size: 0,
      storageKey: `${userId}/${randomUUID()}`,
      ...values,
    })
    .returning();

  return row;
}

export async function createSession(
  userId: string,
  values: Partial<typeof session.$inferInsert> = {},
) {
  const [row] = await db
    .insert(session)
    .values({
      id: randomUUID(),
      token: randomUUID(),
      userId,
      expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      ...values,
    })
    .returning();

  return row;
}
