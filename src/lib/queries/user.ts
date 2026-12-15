import { asc } from "drizzle-orm";
import { db } from "@/db";
import { user } from "@/db/schema";

export async function getRootUserId() {
  const [root] = await db
    .select({ id: user.id })
    .from(user)
    .orderBy(asc(user.createdAt), asc(user.id))
    .limit(1);

  return root?.id ?? null;
}
