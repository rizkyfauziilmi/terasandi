import type { authClient } from "@/lib/auth-client";
import { getInitials } from "@/lib/initials";
import { isAdmin } from "@/lib/is-admin";

export type SessionUser = typeof authClient.$Infer.Session.user;

type UserLike =
  | Partial<
      Pick<SessionUser, "id" | "name" | "username" | "email" | "image" | "role">
    >
  | null
  | undefined;

export function parseUser(user: UserLike) {
  const name = user?.name?.trim() || "Account";
  const username = user?.username ?? null;

  return {
    id: user?.id ?? null,
    name,
    username,
    email: user?.email ?? "",
    image: user?.image ?? null,
    role: user?.role ?? null,
    initials: getInitials(name),
    isAdmin: isAdmin(user?.role),
    isAuthenticated: Boolean(user),
  };
}
