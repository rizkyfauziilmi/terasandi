import { beforeEach, describe, expect, it } from "vitest";

import { db } from "@/db";
import { uploadReservation } from "@/db/schema";
import {
  trashFolders,
  restoreFolders,
  trashFiles,
} from "@/lib/files/trash-unit";
import {
  listFiles,
  listSharedFiles,
  listStarredFiles,
  listTrashedFiles,
} from "@/lib/queries/file";
import {
  listFolders,
  listTrashedFolders,
  loadFolderTree,
} from "@/lib/queries/folder";
import { searchDrive } from "@/lib/queries/search";
import { getServerStorageOverview } from "@/lib/queries/storage";
import { createFile, createFolder, createUser, resetDatabase } from "./helpers";

describe("drive queries", () => {
  beforeEach(resetDatabase);

  it("lists active folders with recursive file counts, scoped to the owner", async () => {
    const owner = await createUser();
    const other = await createUser();
    const root = await createFolder(owner.id, { name: "Root" });
    const child = await createFolder(owner.id, {
      name: "Child",
      parentId: root.id,
    });
    await createFolder(owner.id, {
      name: "Trashed",
      deletedAt: new Date(),
    });
    await createFolder(other.id, { name: "Other" });

    await createFile(owner.id, { name: "a.txt", folderId: root.id, size: 10 });
    await createFile(owner.id, { name: "b.txt", folderId: child.id, size: 20 });
    await createFile(owner.id, {
      name: "deleted.txt",
      folderId: child.id,
      deletedAt: new Date(),
    });

    const rootRows = await listFolders(owner.id, null);
    expect(rootRows.map((row) => [row.name, row.fileCount])).toEqual([
      ["Root", 2],
    ]);

    const active = await loadFolderTree(owner.id, "active");
    expect(active.map((row) => row.name)).toEqual(["Child", "Root"]);

    const all = await loadFolderTree(owner.id, "all");
    expect(all.map((row) => row.name)).toEqual(["Child", "Root", "Trashed"]);
  });

  it("keeps list filters scoped to the owner and the active rows", async () => {
    const owner = await createUser();
    const other = await createUser();
    const folder = await createFolder(owner.id, { name: "Docs" });

    await createFile(owner.id, {
      name: "active.txt",
      folderId: folder.id,
      starredAt: new Date(),
      shareToken: "a".repeat(32),
      sharePasswordHash: "hash",
    });
    await createFile(owner.id, { name: "root.txt", folderId: null });
    await createFile(owner.id, {
      name: "trashed.txt",
      folderId: folder.id,
      deletedAt: new Date(),
    });
    await createFile(other.id, { name: "other.txt", folderId: null });

    expect(
      (await listFiles(owner.id, folder.id)).map((row) => row.name),
    ).toEqual(["active.txt"]);
    expect((await listFiles(owner.id)).map((row) => row.name)).toEqual([
      "root.txt",
    ]);
    expect((await listStarredFiles(owner.id)).map((row) => row.name)).toEqual([
      "active.txt",
    ]);
    expect((await listSharedFiles(owner.id)).map((row) => row.name)).toEqual([
      "active.txt",
    ]);
    expect(
      (await listSharedFiles(owner.id)).map((row) => row.sharePassword),
    ).toEqual([true]);
  });

  it("searches names literally and reports the folder path", async () => {
    const owner = await createUser();
    const folder = await createFolder(owner.id, { name: "Reports" });

    await createFile(owner.id, {
      name: "100% done.txt",
      folderId: folder.id,
    });
    await createFile(owner.id, { name: "100x done.txt", folderId: folder.id });
    await createFile(owner.id, {
      name: "100% deleted.txt",
      folderId: folder.id,
      deletedAt: new Date(),
    });

    const results = await searchDrive(owner.id, "100%");

    expect(results.files.map((row) => row.record.name)).toEqual([
      "100% done.txt",
    ]);
    expect(results.files[0].path).toEqual([
      { id: folder.id, name: folder.name },
    ]);
    expect(results.folders).toEqual([]);
  });

  it("trashes a folder as one unit and restores its subtree", async () => {
    const owner = await createUser();
    const root = await createFolder(owner.id, { name: "Root" });
    const child = await createFolder(owner.id, {
      name: "Child",
      parentId: root.id,
    });
    const inside = await createFile(owner.id, {
      name: "inside.txt",
      folderId: child.id,
    });
    const outside = await createFile(owner.id, {
      name: "outside.txt",
      folderId: null,
    });

    const trashed = await trashFolders(owner.id, [root.id]);
    expect(trashed).toEqual({ folderIds: [root.id], fileIds: [inside.id] });

    await trashFiles(owner.id, [outside.id]);

    expect(await loadFolderTree(owner.id, "active")).toEqual([]);
    expect((await listTrashedFolders(owner.id)).map((row) => row.name)).toEqual(
      ["Root"],
    );
    expect((await listTrashedFiles(owner.id)).map((row) => row.name)).toEqual([
      "outside.txt",
    ]);

    await restoreFolders(owner.id, [root.id]);

    expect(
      (await loadFolderTree(owner.id, "active")).map((row) => row.name).sort(),
    ).toEqual(["Child", "Root"]);
    expect(
      (await listFiles(owner.id, child.id)).map((row) => row.name),
    ).toEqual(["inside.txt"]);
    expect((await listTrashedFiles(owner.id)).map((row) => row.name)).toEqual([
      "outside.txt",
    ]);
  });

  it("totals live files, trash, and reservations for the server overview", async () => {
    const owner = await createUser({ storageQuotaBytes: 1000 });

    await createFile(owner.id, { name: "live.txt", size: 300 });
    await createFile(owner.id, {
      name: "trashed.txt",
      size: 200,
      deletedAt: new Date(),
    });
    await db.insert(uploadReservation).values({
      id: "reservation",
      userId: owner.id,
      sizeBytes: 100,
      storageKey: `${owner.id}/reservation`,
      expiresAt: new Date(Date.now() + 60_000),
    });

    const overview = await getServerStorageOverview();

    expect(overview).toMatchObject({
      fileBytes: 500,
      trashBytes: 200,
      reservedBytes: 100,
      usedBytes: 600,
      fileCount: 2,
      trashCount: 1,
      reservationCount: 1,
      userCount: 1,
    });
  });
});
