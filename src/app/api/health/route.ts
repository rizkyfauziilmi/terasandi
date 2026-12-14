import { sql } from "drizzle-orm";
import { db } from "@/db";

// Container healthcheck: proves the app can reach Postgres. Storage is checked
// lazily on first upload, so a MinIO outage does not fail this probe.
export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({ status: "ok" });
  } catch {
    return Response.json({ status: "error" }, { status: 503 });
  }
}
