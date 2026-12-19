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

export async function listFolders(
  userId: string,
  parentId: string | null = null,
): Promise<FolderWithCount[]> {
  const rows = await db
    .select(folderRecordColumns)
    .from(folder)
    .where(
      and(
        eq(folder.userId, userId),
        parentId ? eq(folder.parentId, parentId) : isNull(folder.parentId),
        isNull(folder.deletedAt),
      ),
    )
    .orderBy(asc(folder.name));

  if (!rows.length) {
    return [];
  }

  const [activeFolders, directCounts] = await Promise.all([
    db
      .select({ id: folder.id, parentId: folder.parentId })
      .from(folder)
      .where(and(eq(folder.userId, userId), isNull(folder.deletedAt))),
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
  const childrenByParent = new Map<string, string[]>();

  for (const row of activeFolders) {
    if (!row.parentId) continue;

    const children = childrenByParent.get(row.parentId) ?? [];
    children.push(row.id);
    childrenByParent.set(row.parentId, children);
  }

  const directByFolder = new Map(
    directCounts
      .filter((row) => row.folderId !== null)
      .map((row) => [row.folderId as string, Number(row.count)]),
  );
  const totals = new Map<string, number>();

  function totalFiles(folderId: string, visiting: Set<string>): number {
    const cached = totals.get(folderId);

    if (cached !== undefined) return cached;
    if (visiting.has(folderId)) return 0;

    visiting.add(folderId);
    let total = directByFolder.get(folderId) ?? 0;

    for (const childId of childrenByParent.get(folderId) ?? []) {
      total += totalFiles(childId, visiting);
    }

    visiting.delete(folderId);
    totals.set(folderId, total);
    return total;
  }

  return rows.map((row) => ({
    ...serializeFolder(row),
    fileCount: totalFiles(row.id, new Set()),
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
  const [root] = await db
    .select({
      id: folder.id,
      name: folder.name,
      parentId: folder.parentId,
      updatedAt: folder.updatedAt,
    })
    .from(folder)
    .where(
      and(
        eq(folder.id, folderId),
        eq(folder.userId, userId),
        isNull(folder.deletedAt),
      ),
    )
    .limit(1);

  if (!root) {
    return null;
  }

  const allFolders = await db
    .select({
      id: folder.id,
      name: folder.name,
      parentId: folder.parentId,
      updatedAt: folder.updatedAt,
    })
    .from(folder)
    .where(and(eq(folder.userId, userId), isNull(folder.deletedAt)))
    .orderBy(asc(folder.name));
  const childrenByParent = new Map<string, string[]>();

  for (const row of allFolders) {
    if (!row.parentId) continue;

    const children = childrenByParent.get(row.parentId) ?? [];
    children.push(row.id);
    childrenByParent.set(row.parentId, children);
  }

  const subtreeIds = new Set<string>();
  const queue = [root.id];

  while (queue.length) {
    const id = queue.pop();

    if (!id || subtreeIds.has(id)) continue;

    subtreeIds.add(id);
    queue.push(...(childrenByParent.get(id) ?? []));
  }

  const folders = allFolders.filter((row) => subtreeIds.has(row.id));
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
    root,
    folders,
    files: files.flatMap((row) =>
      row.folderId ? [{ ...row, folderId: row.folderId }] : [],
    ),
  };
}

export async function listFolderTree(userId: string): Promise<FolderRecord[]> {
  const rows = await db
    .select(folderRecordColumns)
    .from(folder)
    .where(and(eq(folder.userId, userId), isNull(folder.deletedAt)))
    .orderBy(asc(folder.name));

  return rows.map(serializeFolder);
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
  const crumbs: FolderCrumb[] = [];
  const seen = new Set<string>();
  let currentId: string | null = folderId;

  while (currentId && !seen.has(currentId)) {
    seen.add(currentId);

    const [row] = await db
      .select({ id: folder.id, name: folder.name, parentId: folder.parentId })
      .from(folder)
      .where(
        and(
          eq(folder.id, currentId),
          eq(folder.userId, userId),
          isNull(folder.deletedAt),
        ),
      )
      .limit(1);

    if (!row) {
      break;
    }

    crumbs.unshift({ id: row.id, name: row.name });
    currentId = row.parentId;
  }

  return crumbs;
}
