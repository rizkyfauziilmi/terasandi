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

export async function listManagedUsers() {
  return db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      username: user.username,
      displayUsername: user.displayUsername,
      image: user.image,
      role: user.role,
      banned: user.banned,
      banReason: user.banReason,
      banExpires: user.banExpires,
      createdAt: user.createdAt,
    })
    .from(user)
    .orderBy(asc(user.createdAt), asc(user.id))
    .limit(100);
}
