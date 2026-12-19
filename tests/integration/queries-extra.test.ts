import { beforeEach, describe, expect, it } from "vitest";

import {
  getFileById,
  getFileByShareToken,
  listRecentFiles,
} from "@/lib/queries/file";
import {
  getActiveFolder,
  getFolderArchiveData,
  getFolderBreadcrumbs,
} from "@/lib/queries/folder";
import { getStorageOverview, listUserStorage } from "@/lib/queries/storage";
import { setStoredAppSettings } from "@/lib/settings/app-settings";
import { BYTES_PER_GB } from "@/lib/files/record";
import { createFile, createFolder, createUser, resetDatabase } from "./helpers";

describe("folder and file lookups", () => {
  beforeEach(resetDatabase);

  it("scopes active folder lookups and validates UUIDs", async () => {
    const owner = await createUser();
    const other = await createUser();
    const folder = await createFolder(owner.id, { name: "Docs" });
    const trashed = await createFolder(owner.id, {
      name: "Old",
      deletedAt: new Date(),
    });

    expect((await getActiveFolder(folder.id, owner.id))?.name).toBe("Docs");
    expect(await getActiveFolder(folder.id, other.id)).toBeNull();
    expect(await getActiveFolder(trashed.id, owner.id)).toBeNull();
    expect(await getActiveFolder("not-a-uuid", owner.id)).toBeNull();
  });

  it("builds breadcrumbs from the root down", async () => {
    const owner = await createUser();
    const root = await createFolder(owner.id, { name: "Root" });
    const child = await createFolder(owner.id, {
      name: "Child",
      parentId: root.id,
    });
    const leaf = await createFolder(owner.id, {
      name: "Leaf",
      parentId: child.id,
    });

    expect(await getFolderBreadcrumbs(owner.id, leaf.id)).toEqual([
      { id: root.id, name: "Root" },
      { id: child.id, name: "Child" },
      { id: leaf.id, name: "Leaf" },
    ]);
    expect(await getFolderBreadcrumbs(owner.id, root.id)).toEqual([
      { id: root.id, name: "Root" },
    ]);
  });

  it("collects archive data for the full active subtree only", async () => {
    const owner = await createUser();
    const other = await createUser();
    const root = await createFolder(owner.id, { name: "Root" });
    const child = await createFolder(owner.id, {
      name: "Child",
      parentId: root.id,
    });
    await createFolder(owner.id, {
      name: "Deleted",
      parentId: root.id,
      deletedAt: new Date(),
    });
    await createFile(owner.id, { name: "b.txt", folderId: root.id });
    await createFile(owner.id, { name: "a.txt", folderId: child.id });
    await createFile(owner.id, {
      name: "deleted.txt",
      folderId: root.id,
      deletedAt: new Date(),
    });
    await createFile(other.id, { name: "other.txt", folderId: null });

    const archive = await getFolderArchiveData(owner.id, root.id);

    expect(archive?.root.id).toBe(root.id);
    expect(archive?.folders.map((row) => row.name).sort()).toEqual([
      "Child",
      "Root",
    ]);
    expect(archive?.files.map((row) => row.name)).toEqual(["a.txt", "b.txt"]);
    expect(await getFolderArchiveData(other.id, root.id)).toBeNull();
    expect(await getFolderArchiveData(owner.id, "missing")).toBeNull();
  });

  it("orders recent files by last viewed or created time and hides trash", async () => {
    const owner = await createUser();
    await createFile(owner.id, {
      name: "created-later.txt",
      createdAt: new Date("2026-01-03T00:00:00.000Z"),
    });
    await createFile(owner.id, {
      name: "viewed-first.txt",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      lastViewedAt: new Date("2026-01-04T00:00:00.000Z"),
    });
    await createFile(owner.id, {
      name: "viewed-second.txt",
      createdAt: new Date("2026-01-02T00:00:00.000Z"),
      lastViewedAt: new Date("2026-01-02T12:00:00.000Z"),
    });
    await createFile(owner.id, {
      name: "deleted.txt",
      deletedAt: new Date(),
      lastViewedAt: new Date("2026-01-05T00:00:00.000Z"),
    });

    expect((await listRecentFiles(owner.id)).map((row) => row.name)).toEqual([
      "viewed-first.txt",
      "created-later.txt",
      "viewed-second.txt",
    ]);
  });

  it("looks up files by owner and share token, hiding trashed rows", async () => {
    const owner = await createUser();
    const other = await createUser();
    const shared = await createFile(owner.id, {
      name: "shared.txt",
      shareToken: "a".repeat(32),
      shareExpiresAt: new Date("2026-02-01T00:00:00.000Z"),
      sharePasswordHash: "hash",
    });
    await createFile(owner.id, {
      name: "trashed.txt",
      shareToken: "b".repeat(32),
      deletedAt: new Date(),
    });

    expect((await getFileById(shared.id, owner.id))?.name).toBe("shared.txt");
    expect(await getFileById(shared.id, other.id)).toBeNull();

    const byToken = await getFileByShareToken("a".repeat(32));
    expect(byToken).toMatchObject({
      id: shared.id,
      sharePasswordHash: "hash",
      sharePassword: true,
    });
    expect(await getFileByShareToken("b".repeat(32))).toBeNull();
  });
});

describe("storage summaries", () => {
  beforeEach(resetDatabase);

  it("returns per-user and overview usage with capacity checks", async () => {
    const owner = await createUser({ storageQuotaBytes: 2 * BYTES_PER_GB });
    const other = await createUser({ storageQuotaBytes: 3 * BYTES_PER_GB });
    await createFile(owner.id, { name: "a.txt", size: 400 });
    await createFile(owner.id, {
      name: "trashed.txt",
      size: 100,
      deletedAt: new Date(),
    });
    await createFile(other.id, { name: "b.txt", size: 700 });

    expect(
      (await listUserStorage())
        .map((row) => [row.userId, row.quotaBytes, row.usedBytes])
        .sort(),
    ).toEqual(
      [
        [owner.id, 2 * BYTES_PER_GB, 500],
        [other.id, 3 * BYTES_PER_GB, 700],
      ].sort(),
    );

    await setStoredAppSettings({
      maxUploadSizeBytes: BYTES_PER_GB,
      storageCapacityBytes: 1000,
      defaultUserQuotaBytes: 10 * BYTES_PER_GB,
    });

    const overview = await getStorageOverview(owner.id);
    expect(overview).toEqual({
      usedBytes: 500,
      quotaBytes: 2 * BYTES_PER_GB,
      serverFull: true,
    });
    expect(await getStorageOverview("missing")).toBeNull();
  });

  it("reports unlimited storage when capacity is zero", async () => {
    const user = await createUser();

    expect(await getStorageOverview(user.id)).toEqual({
      usedBytes: 0,
      quotaBytes: 10 * BYTES_PER_GB,
      serverFull: false,
    });
  });
});
