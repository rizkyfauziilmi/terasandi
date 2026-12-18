"use server";

import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { db } from "@/db";
import { session } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { requireAdmin } from "@/lib/auth/session";
import {
  revokeAllSessionsSchema,
  revokeSessionSchema,
} from "./_components/session-schema";

export async function revokeUserSession(input: {
  userId: string;
  sessionId: string;
}): Promise<{ error?: string }> {
  if (!(await requireAdmin())) {
    return { error: "Unauthorized" };
  }

  const parsed = revokeSessionSchema.safeParse(input);

  if (!parsed.success) {
    return { error: "Invalid session." };
  }

  const [target] = await db
    .select({ token: session.token })
    .from(session)
    .where(
      and(
        eq(session.id, parsed.data.sessionId),
        eq(session.userId, parsed.data.userId),
      ),
    )
    .limit(1);

  if (!target) {
    return { error: "Session not found." };
  }

  try {
    await auth.api.revokeUserSession({
      body: { sessionToken: target.token },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      return { error: error.message || "Could not revoke session." };
    }

    throw error;
  }

  revalidatePath(`/dashboard/users/${parsed.data.userId}`);
  revalidatePath("/dashboard");

  return {};
}

export async function revokeAllUserSessions(input: {
  userId: string;
}): Promise<{ error?: string }> {
  if (!(await requireAdmin())) {
    return { error: "Unauthorized" };
  }

  const parsed = revokeAllSessionsSchema.safeParse(input);

  if (!parsed.success) {
    return { error: "Invalid user." };
  }

  try {
    await auth.api.revokeUserSessions({
      body: { userId: parsed.data.userId },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      return { error: error.message || "Could not revoke sessions." };
    }

    throw error;
  }

  revalidatePath(`/dashboard/users/${parsed.data.userId}`);
  revalidatePath("/dashboard");

  return {};
}
