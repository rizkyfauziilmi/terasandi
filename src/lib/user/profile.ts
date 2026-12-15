import type { authClient } from "@/lib/auth/client";
import { getInitials } from "@/lib/user/initials";
import { isAdmin } from "@/lib/auth/is-admin";

export type SessionUser = typeof authClient.$Infer.Session.user;

type UserLike =
  | Partial<
      Pick<
        SessionUser,
        | "id"
        | "name"
        | "username"
        | "displayUsername"
        | "email"
        | "image"
        | "role"
      >
    >
  | null
  | undefined;

export function parseUser(user: UserLike) {
  const name = user?.name?.trim() || "Account";
  const displayUsername = user?.displayUsername || user?.username || null;

  return {
    id: user?.id ?? null,
    name,
    displayUsername,
    email: user?.email ?? "",
    image: user?.image ?? null,
    role: user?.role ?? null,
    initials: getInitials(name),
    isAdmin: isAdmin(user?.role),
    isAuthenticated: Boolean(user),
  };
}
