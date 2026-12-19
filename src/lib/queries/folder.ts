import {
  and,
  asc,
  desc,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from "drizzle-orm";

import { db } from "@/db";
import { file, folder } from "@/db/schema";
import {
  countFolderFiles,
  getFolderPath,
  getFolderSubtree,
  serializeFolder,
  type FolderArchiveFile,
  type FolderArchiveFolder,
  type FolderCrumb,
  type FolderRecord,
  type FolderWithCount,
} from "@/lib/files/folder";

export const folderRecordColumns = {
  id: folder.id,
  name: folder.name,
  parentId: folder.parentId,
  deletedAt: folder.deletedAt,
  createdAt: folder.createdAt,
  updatedAt: folder.updatedAt,
};

export type FolderScope = "active" | "all";

type FolderQueryExecutor = Pick<typeof db, "select">;

export async function loadFolderTree(
  userId: string,
  scope: FolderScope = "active",
  executor: FolderQueryExecutor = db,
): Promise<FolderRecord[]> {
  const rows = await executor
    .select(folderRecordColumns)
    .from(folder)
    .where(
      scope === "active"
        ? and(eq(folder.userId, userId), isNull(folder.deletedAt))
        : eq(folder.userId, userId),
    )
    .orderBy(asc(folder.name));

  return rows.map(serializeFolder);
}

export async function listFolders(
  userId: string,
  parentId: string | null = null,
): Promise<FolderWithCount[]> {
  const [activeFolders, directCounts] = await Promise.all([
    loadFolderTree(userId, "active"),
    db
      .select({
        folderId: file.folderId,
        count: sql<string>`count(*)::text`,
      })
      .from(file)
      .where(
        and(
          eq(file.userId, userId),
          isNull(file.deletedAt),
          isNotNull(file.folderId),
        ),
      )
      .groupBy(file.folderId),
  ]);
  const rows = activeFolders.filter((row) => row.parentId === parentId);

  if (!rows.length) {
    return [];
  }

  const directByFolder = new Map(
    directCounts
      .filter((row) => row.folderId !== null)
      .map((row) => [row.folderId as string, Number(row.count)]),
  );
  const totals = countFolderFiles(activeFolders, directByFolder);

  return rows.map((row) => ({
    ...row,
    fileCount: totals.get(row.id) ?? 0,
  }));
}

export async function getFolderArchiveData(
  userId: string,
  folderId: string,
): Promise<{
  root: FolderArchiveFolder;
  folders: FolderArchiveFolder[];
  files: FolderArchiveFile[];
} | null> {
  const activeFolders = await loadFolderTree(userId, "active");
  const root = activeFolders.find((row) => row.id === folderId);

  if (!root) {
    return null;
  }

  const subtreeIds = new Set(
    getFolderSubtree(activeFolders, folderId).map((row) => row.id),
  );
  const folders = activeFolders
    .filter((row) => subtreeIds.has(row.id))
    .map((row) => ({
      id: row.id,
      name: row.name,
      parentId: row.parentId,
      updatedAt: new Date(row.updatedAt),
    }));
  const files = await db
    .select({
      id: file.id,
      folderId: file.folderId,
      name: file.name,
      storageKey: file.storageKey,
      updatedAt: file.updatedAt,
    })
    .from(file)
    .where(
      and(
        eq(file.userId, userId),
        isNull(file.deletedAt),
        inArray(file.folderId, Array.from(subtreeIds)),
      ),
    )
    .orderBy(asc(file.name));

  return {
    root: {
      id: root.id,
      name: root.name,
      parentId: root.parentId,
      updatedAt: new Date(root.updatedAt),
    },
    folders,
    files: files.flatMap((row) =>
      row.folderId ? [{ ...row, folderId: row.folderId }] : [],
    ),
  };
}

export async function listFolderTree(userId: string): Promise<FolderRecord[]> {
  return loadFolderTree(userId, "active");
}

export async function listTrashedFolders(
  userId: string,
): Promise<FolderRecord[]> {
  const rows = await db
    .select(folderRecordColumns)
    .from(folder)
    .where(
      and(
        eq(folder.userId, userId),
        isNotNull(folder.deletedAt),
        or(isNull(folder.trashRootId), eq(folder.trashRootId, folder.id)),
      ),
    )
    .orderBy(desc(folder.deletedAt));

  return rows.map(serializeFolder);
}

export async function getFolder(
  id: string,
  userId: string,
): Promise<FolderRecord | null> {
  const [row] = await db
    .select(folderRecordColumns)
    .from(folder)
    .where(
      and(
        eq(folder.id, id),
        eq(folder.userId, userId),
        isNull(folder.deletedAt),
      ),
    )
    .limit(1);

  return row ? serializeFolder(row) : null;
}

export async function getFolderBreadcrumbs(
  userId: string,
  folderId: string,
): Promise<FolderCrumb[]> {
  const activeFolders = await loadFolderTree(userId, "active");

  return getFolderPath(activeFolders, folderId).map(({ id, name }) => ({
    id,
    name,
  }));
}
