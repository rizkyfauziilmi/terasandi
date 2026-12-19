import "dotenv/config";
import { Client } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

// Integration and end-to-end tests each get a throwaway database next to the
// development one, so a run never truncates real data.
export function testDatabaseUrl(name) {
  if (!/^[a-z0-9_]+$/.test(name)) {
    throw new Error(`Invalid test database name: ${name}`);
  }

  const base = process.env.DATABASE_URL;

  if (!base) {
    throw new Error("DATABASE_URL is not set; copy .env.example to .env");
  }

  const url = new URL(base);
  url.pathname = `/${name}`;

  return url.toString();
}

export async function prepareTestDatabase(name) {
  const target = testDatabaseUrl(name);
  const adminUrl = new URL(target);
  adminUrl.pathname = "/postgres";

  const admin = new Client({ connectionString: adminUrl.toString() });
  await admin.connect();

  try {
    const { rowCount } = await admin.query(
      "select 1 from pg_database where datname = $1",
      [name],
    );

    if (!rowCount) {
      await admin.query(`create database "${name}"`);
    }
  } finally {
    await admin.end();
  }

  const client = new Client({ connectionString: target });
  await client.connect();

  try {
    await migrate(drizzle(client), { migrationsFolder: "drizzle" });
    // Every run starts from an empty schema; the migration journal lives in
    // its own schema, so it survives this truncate.
    await client.query(`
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
  } finally {
    await client.end();
  }
}
