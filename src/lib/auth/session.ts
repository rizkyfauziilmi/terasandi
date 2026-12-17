import { headers } from "next/headers";

import { isAdmin } from "@/lib/auth/is-admin";
import { auth } from "@/lib/auth/server";

// Shared auth guards for Server Actions, route handlers, and Server Components.
// They return null instead of redirecting so actions can answer with an error
// while pages decide where to send the visitor.
export async function requireUser() {
  const session = await auth.api.getSession({ headers: await headers() });

  return session?.user ?? null;
}

export async function requireAdmin() {
  const user = await requireUser();

  if (!user || !isAdmin(user.role)) {
    return null;
  }

  return user;
}
