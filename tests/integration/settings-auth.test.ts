import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db";
import { appSetting } from "@/db/schema";
import { BYTES_PER_GB } from "@/lib/files/record";
import { getUserSessionsForAdmin } from "@/lib/queries/sessions";
import { getRootUserId, listManagedUsers } from "@/lib/queries/user";
import {
  getStoredAppSettings,
  setStoredAppSettings,
} from "@/lib/settings/app-settings";
import {
  getUserUploadConcurrency,
  setUserUploadConcurrency,
} from "@/lib/settings/user-settings";
import { createSession, createUser, resetDatabase } from "./helpers";

describe("app and user settings", () => {
  beforeEach(resetDatabase);

  it("returns documented defaults until settings are stored", async () => {
    expect(await getStoredAppSettings()).toEqual({
      maxUploadSizeBytes: BYTES_PER_GB,
      storageCapacityBytes: 0,
      defaultUserQuotaBytes: 10 * BYTES_PER_GB,
    });
  });

  it("upserts a single app settings row", async () => {
    await setStoredAppSettings({
      maxUploadSizeBytes: 512 * 1024 ** 2,
      storageCapacityBytes: 100 * BYTES_PER_GB,
      defaultUserQuotaBytes: 5 * BYTES_PER_GB,
    });
    await setStoredAppSettings({
      maxUploadSizeBytes: 2 * BYTES_PER_GB,
      storageCapacityBytes: 0,
      defaultUserQuotaBytes: 20 * BYTES_PER_GB,
    });

    expect(await getStoredAppSettings()).toEqual({
      maxUploadSizeBytes: 2 * BYTES_PER_GB,
      storageCapacityBytes: 0,
      defaultUserQuotaBytes: 20 * BYTES_PER_GB,
    });
  });

  it("serves app settings from the cache until they are updated", async () => {
    const initial = {
      maxUploadSizeBytes: BYTES_PER_GB,
      storageCapacityBytes: 0,
      defaultUserQuotaBytes: 10 * BYTES_PER_GB,
    };
    await setStoredAppSettings(initial);
    expect(await getStoredAppSettings()).toEqual(initial);

    await db
      .update(appSetting)
      .set({ defaultUserQuotaBytes: 99 * BYTES_PER_GB })
      .where(eq(appSetting.id, 1));
    expect(await getStoredAppSettings()).toEqual(initial);

    const updated = { ...initial, defaultUserQuotaBytes: 5 * BYTES_PER_GB };
    await setStoredAppSettings(updated);
    expect(await getStoredAppSettings()).toEqual(updated);
  });

  it("reads and clamps each user's upload concurrency", async () => {
    const user = await createUser();

    expect(await getUserUploadConcurrency(user.id)).toBe(4);
    expect(await getUserUploadConcurrency("missing-user")).toBe(4);

    await setUserUploadConcurrency(user.id, 12);
    expect(await getUserUploadConcurrency(user.id)).toBe(12);

    await setUserUploadConcurrency(user.id, 999);
    expect(await getUserUploadConcurrency(user.id)).toBe(16);

    await setUserUploadConcurrency(user.id, 0);
    expect(await getUserUploadConcurrency(user.id)).toBe(1);
  });
});

describe("root user and admin session queries", () => {
  beforeEach(resetDatabase);

  it("returns the oldest user as the root, or null when empty", async () => {
    expect(await getRootUserId()).toBeNull();

    const newer = await createUser({
      createdAt: new Date("2026-02-01T00:00:00.000Z"),
    });
    const root = await createUser({
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    expect(await getRootUserId()).toBe(root.id);
    expect(await getRootUserId()).not.toBe(newer.id);
  });

  it("lists managed users oldest first with admin fields", async () => {
    const newer = await createUser({
      name: "Newer",
      username: "newer",
      displayUsername: "Newer",
      role: "user",
      createdAt: new Date("2026-02-01T00:00:00.000Z"),
    });
    const root = await createUser({
      name: "Root",
      username: "root",
      displayUsername: "Root",
      role: "admin",
      banned: true,
      banReason: "spam",
      banExpires: new Date("2026-01-02T00:00:00.000Z"),
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const users = await listManagedUsers();

    expect(users.map((row) => row.id)).toEqual([root.id, newer.id]);
    expect(users[0]).toMatchObject({
      id: root.id,
      name: "Root",
      username: "root",
      displayUsername: "Root",
      role: "admin",
      banned: true,
      banReason: "spam",
      banExpires: new Date("2026-01-02T00:00:00.000Z"),
    });
  });

  it("returns active sessions only, newest first, without exposing tokens", async () => {
    const user = await createUser({
      username: "ada",
      displayUsername: "Ada",
      role: "admin",
      banned: true,
      banReason: "spam",
      banExpires: new Date("2026-01-02T00:00:00.000Z"),
    });
    const other = await createUser();
    const older = await createSession(user.id, {
      updatedAt: new Date("2026-01-01T00:00:00.000Z"),
      userAgent: "curl/8.0",
    });
    const newer = await createSession(user.id, {
      updatedAt: new Date("2026-01-03T00:00:00.000Z"),
      userAgent: "Mozilla/5.0",
    });
    await createSession(user.id, {
      expiresAt: new Date("2020-01-01T00:00:00.000Z"),
    });
    await createSession(other.id);

    const result = await getUserSessionsForAdmin(user.id);

    expect(result).not.toBeNull();
    expect(result?.user).toMatchObject({
      id: user.id,
      username: "ada",
      displayUsername: "Ada",
      role: "admin",
      banned: true,
      banReason: "spam",
      banExpires: "2026-01-02T00:00:00.000Z",
    });
    expect(result?.sessions.map((row) => row.id)).toEqual([newer.id, older.id]);
    expect(result?.sessions[0]).not.toHaveProperty("token");
    expect(await getUserSessionsForAdmin("missing")).toBeNull();
  });
});
