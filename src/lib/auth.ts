import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { username } from "better-auth/plugins/username";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { isAdmin } from "@/lib/is-admin";
import { getRootUserId } from "@/lib/root-user";

type AdminGuardBody = {
  userId?: string;
  role?: unknown;
  data?: { role?: unknown };
};

const ROOT_GUARDED_PATHS = new Set([
  "/admin/remove-user",
  "/admin/set-role",
  "/admin/update-user",
]);

function roleIncludesAdmin(role: unknown) {
  if (Array.isArray(role)) {
    return role.includes("admin");
  }

  return isAdmin(typeof role === "string" ? role : null);
}

// Better Auth splits the env var on commas without trimming, so a space after
// a comma would silently drop that origin. Trim it here as well.
const trustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  trustedOrigins,
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    // Accounts are created by an admin. The first admin comes from onboarding.
    disableSignUp: true,
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (!ROOT_GUARDED_PATHS.has(ctx.path)) {
        return;
      }

      const body = ctx.body as AdminGuardBody | undefined;
      const rootUserId = await getRootUserId();

      if (!body?.userId || !rootUserId || body.userId !== rootUserId) {
        return;
      }

      if (ctx.path === "/admin/remove-user") {
        throw new APIError("BAD_REQUEST", {
          message: "The root admin cannot be removed.",
        });
      }

      if (ctx.path === "/admin/set-role" && !roleIncludesAdmin(body.role)) {
        throw new APIError("BAD_REQUEST", {
          message: "The root admin cannot be downgraded.",
        });
      }

      if (
        ctx.path === "/admin/update-user" &&
        body.data &&
        "role" in body.data &&
        !roleIncludesAdmin(body.data.role)
      ) {
        throw new APIError("BAD_REQUEST", {
          message: "The root admin cannot be downgraded.",
        });
      }
    }),
  },
  plugins: [admin(), username(), nextCookies()],
});
