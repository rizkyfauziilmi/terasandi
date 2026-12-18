import { and, desc, eq, gt } from "drizzle-orm";

import { db } from "@/db";
import { session, user } from "@/db/schema";

export type AdminSessionRecord = {
  id: string;
  createdAt: string;
  updatedAt: string;
  expiresAt: string;
  ipAddress: string | null;
  userAgent: string | null;
  impersonatedBy: string | null;
};

export type AdminUserSessions = {
  user: {
    id: string;
    name: string;
    email: string;
    username: string | null;
    displayUsername: string | null;
    image: string | null;
    role: string | null;
    banned: boolean;
    banReason: string | null;
    banExpires: string | null;
    createdAt: string;
  };
  sessions: AdminSessionRecord[];
};

// Session tokens never leave the server: the page only needs metadata, and
// revocation resolves the token by session id in a Server Action.
export async function getUserSessionsForAdmin(
  userId: string,
): Promise<AdminUserSessions | null> {
  const [target] = await db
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
    .where(eq(user.id, userId))
    .limit(1);

  if (!target) {
    return null;
  }

  const rows = await db
    .select({
      id: session.id,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      expiresAt: session.expiresAt,
      ipAddress: session.ipAddress,
      userAgent: session.userAgent,
      impersonatedBy: session.impersonatedBy,
    })
    .from(session)
    .where(and(eq(session.userId, userId), gt(session.expiresAt, new Date())))
    .orderBy(desc(session.updatedAt));

  return {
    user: {
      ...target,
      banned: Boolean(target.banned),
      banExpires: target.banExpires?.toISOString() ?? null,
      createdAt: target.createdAt.toISOString(),
    },
    sessions: rows.map((row) => ({
      ...row,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      expiresAt: row.expiresAt.toISOString(),
    })),
  };
}
