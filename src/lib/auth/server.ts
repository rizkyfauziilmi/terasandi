import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { admin } from "better-auth/plugins/admin";
import { username } from "better-auth/plugins/username";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { isAdmin } from "@/lib/auth/is-admin";
import { getRootUserId } from "@/lib/queries/user";
import { deleteObjectsByPrefix } from "@/lib/files/storage";
import { getStoredAppSettings } from "@/lib/settings/app-settings";

type AdminGuardBody = {
  userId?: string;
  role?: unknown;
  data?: { role?: unknown; banned?: unknown };
};

const ROOT_GUARDED_PATHS = new Set([
  "/admin/remove-user",
  "/admin/set-role",
  "/admin/update-user",
  "/admin/ban-user",
  "/admin/impersonate-user",
]);

function roleIncludesAdmin(role: unknown) {
  if (Array.isArray(role)) {
    return role.includes("admin");
  }

  return isAdmin(typeof role === "string" ? role : null);
}

// Removing a user cascades their rows away, but the stored objects have no
// database link, so they are cleared by prefix here. After hooks also run when
// the endpoint returns an error, hence the success check.
const removeUserFiles = createAuthMiddleware(async (ctx) => {
  if (ctx.path !== "/admin/remove-user") {
    return;
  }

  if (
    (ctx.context.returned as { success?: boolean } | undefined)?.success !==
    true
  ) {
    return;
  }

  const userId = (ctx.body as { userId?: string } | undefined)?.userId;

  if (!userId) {
    return;
  }

  await deleteObjectsByPrefix(`${userId}/`).catch((error) =>
    ctx.context.logger.error("Could not delete files for removed user", error),
  );
});

// Better Auth splits the env var on commas without trimming, so a space after
// a comma would silently drop that origin. Trim it here as well.
const trustedOrigins = (process.env.BETTER_AUTH_TRUSTED_ORIGINS ?? "")
  .split(",")
  .map((origin) => origin.trim())
  .filter(Boolean);

export const auth = betterAuth({
  database: drizzleAdapter(db, { provider: "pg", schema }),
  trustedOrigins,
  user: {
    additionalFields: {
      storageQuotaBytes: {
        type: "number",
        required: false,
        input: false,
      },
      uploadConcurrency: {
        type: "number",
        required: false,
        input: false,
      },
      tourCompletedAt: {
        type: "date",
        required: false,
        input: false,
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    autoSignIn: false,
    // Accounts are created by an admin. The first admin comes from onboarding.
    disableSignUp: true,
  },
  databaseHooks: {
    user: {
      create: {
        before: async (newUser) => {
          const { defaultUserQuotaBytes } = await getStoredAppSettings();

          return {
            data: { ...newUser, storageQuotaBytes: defaultUserQuotaBytes },
          };
        },
      },
    },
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

      if (ctx.path === "/admin/ban-user") {
        throw new APIError("BAD_REQUEST", {
          message: "The root admin cannot be banned.",
        });
      }

      if (ctx.path === "/admin/impersonate-user") {
        throw new APIError("BAD_REQUEST", {
          message: "The root admin cannot be impersonated.",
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

      if (
        ctx.path === "/admin/update-user" &&
        body.data &&
        body.data.banned === true
      ) {
        throw new APIError("BAD_REQUEST", {
          message: "The root admin cannot be banned.",
        });
      }
    }),
    after: removeUserFiles,
  },
  plugins: [admin(), username(), nextCookies()],
});
