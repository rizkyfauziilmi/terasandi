import { and, eq, inArray, isNotNull, isNull, ne, or } from "drizzle-orm";

import { db } from "@/db";
import { file, folder } from "@/db/schema";
import {
  collectFolderSubtreeIds,
  getFolderSubtree,
  getTopMostFolderIds,
} from "@/lib/files/folder";
import { deleteObjects } from "@/lib/files/storage";

export function trashedFileFilter(userId: string) {
  return and(eq(file.userId, userId), isNotNull(file.deletedAt));
}

export function trashedFolderFilter(userId: string) {
  return and(eq(folder.userId, userId), isNotNull(folder.deletedAt));
}

export function trashedFileRootFilter(userId: string) {
  return and(trashedFileFilter(userId), isNull(file.trashRootId));
}

export function trashedFolderRootFilter(userId: string) {
  return and(
    trashedFolderFilter(userId),
    or(isNull(folder.trashRootId), eq(folder.trashRootId, folder.id)),
  );
}

export function planFileRestore(
  files: readonly { id: string; folderId: string | null }[],
  activeFolderIds: ReadonlySet<string>,
) {
  const keepIds: string[] = [];
  const detachIds: string[] = [];

  for (const target of files) {
    if (target.folderId !== null && activeFolderIds.has(target.folderId)) {
      keepIds.push(target.id);
    } else {
      detachIds.push(target.id);
    }
  }

  return { keepIds, detachIds };
}

export function resolveRestoredParentId(
  parentId: string | null,
  activeFolderIds: ReadonlySet<string>,
) {
  return parentId && activeFolderIds.has(parentId) ? parentId : null;
}

// Share tokens are revoked so trashed files cannot be opened by old links.
export async function trashFiles(userId: string, fileIds: string[]) {
  const rows = await db
    .update(file)
    .set({
      deletedAt: new Date(),
      shareToken: null,
      shareExpiresAt: null,
      sharePasswordHash: null,
    })
    .where(
      and(
        eq(file.userId, userId),
        inArray(file.id, fileIds),
        isNull(file.deletedAt),
      ),
    )
    .returning({ id: file.id });

  return rows.map((row) => row.id);
}

export async function trashFolders(userId: string, folderIds: string[]) {
  return db.transaction(async (tx) => {
    const now = new Date();
    const allFolders = await tx
      .select({ id: folder.id, parentId: folder.parentId })
      .from(folder)
      .where(eq(folder.userId, userId));
    const activeFolders = await tx
      .select({ id: folder.id, parentId: folder.parentId })
      .from(folder)
      .where(and(eq(folder.userId, userId), isNull(folder.deletedAt)));
    // If a folder and its ancestor are both selected, only the outer root is
    // processed so the whole subtree shares one trash root.
    const roots = getTopMostFolderIds(activeFolders, folderIds);
    const trashedFolderIds: string[] = [];
    const trashedFileIds: string[] = [];

    for (const root of roots) {
      const subtreeFolderIds = getFolderSubtree(allFolders, root).map(
        (row) => row.id,
      );

      if (!subtreeFolderIds.length) {
        continue;
      }

      const files = await tx
        .select({ id: file.id, deletedAt: file.deletedAt })
        .from(file)
        .where(
          and(
            eq(file.userId, userId),
            inArray(file.folderId, subtreeFolderIds),
          ),
        );
      const activeFileIds = files
        .filter((row) => row.deletedAt === null)
        .map((row) => row.id);
      const trashedFileIdsInSubtree = files
        .filter((row) => row.deletedAt !== null)
        .map((row) => row.id);

      await tx
        .update(folder)
        .set({ deletedAt: now, trashRootId: root })
        .where(
          and(
            eq(folder.userId, userId),
            inArray(folder.id, subtreeFolderIds),
            isNull(folder.deletedAt),
          ),
        );
      // Previously trashed descendants join this folder's trash unit, so
      // restoring or deleting the folder handles them as one item.
      await tx
        .update(folder)
        .set({ trashRootId: root })
        .where(
          and(
            eq(folder.userId, userId),
            inArray(folder.id, subtreeFolderIds),
            isNotNull(folder.deletedAt),
          ),
        );

      if (activeFileIds.length) {
        await tx
          .update(file)
          .set({
            deletedAt: now,
            trashRootId: root,
            shareToken: null,
            shareExpiresAt: null,
            sharePasswordHash: null,
          })
          .where(
            and(
              eq(file.userId, userId),
              inArray(file.id, activeFileIds),
              isNull(file.deletedAt),
            ),
          );
      }

      if (trashedFileIdsInSubtree.length) {
        await tx
          .update(file)
          .set({
            trashRootId: root,
            shareToken: null,
            shareExpiresAt: null,
            sharePasswordHash: null,
          })
          .where(
            and(
              eq(file.userId, userId),
              inArray(file.id, trashedFileIdsInSubtree),
              isNotNull(file.deletedAt),
            ),
          );
      }

      if (files.length) {
        trashedFileIds.push(...files.map((row) => row.id));
      }

      trashedFolderIds.push(root);
    }

    return { folderIds: trashedFolderIds, fileIds: trashedFileIds };
  });
}

export async function restoreFiles(userId: string, fileIds: string[]) {
  return db.transaction(async (tx) => {
    const targets = await tx
      .select({ id: file.id, folderId: file.folderId })
      .from(file)
      .where(
        and(
          eq(file.userId, userId),
          inArray(file.id, fileIds),
          isNotNull(file.deletedAt),
        ),
      );

    if (!targets.length) {
      return [];
    }

    const folderIds = Array.from(
      new Set(
        targets
          .map((target) => target.folderId)
          .filter((id): id is string => id !== null),
      ),
    );
    const activeFolders = folderIds.length
      ? await tx
          .select({ id: folder.id })
          .from(folder)
          .where(
            and(
              eq(folder.userId, userId),
              inArray(folder.id, folderIds),
              isNull(folder.deletedAt),
            ),
          )
      : [];
    const { keepIds, detachIds } = planFileRestore(
      targets,
      new Set(activeFolders.map((row) => row.id)),
    );
    const restored: string[] = [];

    if (keepIds.length) {
      const rows = await tx
        .update(file)
        .set({ deletedAt: null, trashRootId: null })
        .where(
          and(
            eq(file.userId, userId),
            inArray(file.id, keepIds),
            isNotNull(file.deletedAt),
          ),
        )
        .returning({ id: file.id });
      restored.push(...rows.map((row) => row.id));
    }

    if (detachIds.length) {
      const rows = await tx
        .update(file)
        .set({ deletedAt: null, trashRootId: null, folderId: null })
        .where(
          and(
            eq(file.userId, userId),
            inArray(file.id, detachIds),
            isNotNull(file.deletedAt),
          ),
        )
        .returning({ id: file.id });
      restored.push(...rows.map((row) => row.id));
    }

    return restored;
  });
}

export async function restoreFolders(userId: string, folderIds: string[]) {
  return db.transaction(async (tx) => {
    const roots = await tx
      .select({ id: folder.id, parentId: folder.parentId })
      .from(folder)
      .where(
        and(
          eq(folder.userId, userId),
          inArray(folder.id, folderIds),
          isNotNull(folder.deletedAt),
          or(isNull(folder.trashRootId), eq(folder.trashRootId, folder.id)),
        ),
      );
    const activeFolders = await tx
      .select({ id: folder.id })
      .from(folder)
      .where(and(eq(folder.userId, userId), isNull(folder.deletedAt)));
    const activeFolderIds = new Set(activeFolders.map((row) => row.id));
    const restored: string[] = [];

    for (const root of roots) {
      const parentId = resolveRestoredParentId(root.parentId, activeFolderIds);
      const updated = await tx
        .update(folder)
        .set({ deletedAt: null, trashRootId: null, parentId })
        .where(
          and(
            eq(folder.userId, userId),
            eq(folder.id, root.id),
            isNotNull(folder.deletedAt),
          ),
        )
        .returning({ id: folder.id });

      if (!updated.length) {
        continue;
      }

      await tx
        .update(folder)
        .set({ deletedAt: null, trashRootId: null })
        .where(
          and(
            eq(folder.userId, userId),
            eq(folder.trashRootId, root.id),
            ne(folder.id, root.id),
            isNotNull(folder.deletedAt),
          ),
        );
      await tx
        .update(file)
        .set({ deletedAt: null, trashRootId: null })
        .where(
          and(
            eq(file.userId, userId),
            eq(file.trashRootId, root.id),
            isNotNull(file.deletedAt),
          ),
        );

      restored.push(root.id);
    }

    return restored;
  });
}

// Only rows already in the trash can be purged, so ids alone cannot skip it.
export async function deleteFilesForever(userId: string, fileIds: string[]) {
  const rows = await db
    .select({ id: file.id, storageKey: file.storageKey })
    .from(file)
    .where(
      and(
        eq(file.userId, userId),
        inArray(file.id, fileIds),
        isNotNull(file.deletedAt),
      ),
    );

  if (!rows.length) {
    return [];
  }

  const rowIds = rows.map((row) => row.id);

  // Object delete is idempotent, so a retry after a failed row delete is safe.
  await deleteObjects(rows.map((row) => row.storageKey));
  await db
    .delete(file)
    .where(and(eq(file.userId, userId), inArray(file.id, rowIds)));

  return rowIds;
}

export async function deleteFoldersForever(
  userId: string,
  folderIds: string[],
) {
  const roots = await db
    .select({ id: folder.id })
    .from(folder)
    .where(
      and(
        eq(folder.userId, userId),
        inArray(folder.id, folderIds),
        isNotNull(folder.deletedAt),
        or(isNull(folder.trashRootId), eq(folder.trashRootId, folder.id)),
      ),
    );

  if (!roots.length) {
    return [];
  }

  const rootIds = roots.map((row) => row.id);
  const allFolders = await db
    .select({ id: folder.id, parentId: folder.parentId })
    .from(folder)
    .where(eq(folder.userId, userId));
  const subtreeIds = Array.from(collectFolderSubtreeIds(allFolders, rootIds));
  const files = await db
    .select({ id: file.id, storageKey: file.storageKey })
    .from(file)
    .where(and(eq(file.userId, userId), inArray(file.folderId, subtreeIds)));

  if (files.length) {
    await deleteObjects(files.map((row) => row.storageKey));
    await db.delete(file).where(
      and(
        eq(file.userId, userId),
        inArray(
          file.id,
          files.map((row) => row.id),
        ),
      ),
    );
  }

  // Folder rows cascade to descendants through parentId.
  await db
    .delete(folder)
    .where(and(eq(folder.userId, userId), inArray(folder.id, rootIds)));

  return rootIds;
}

export async function emptyTrash(userId: string) {
  const rows = await db
    .select({ storageKey: file.storageKey })
    .from(file)
    .where(trashedFileFilter(userId));
  const trashedFolders = await db
    .select({ id: folder.id })
    .from(folder)
    .where(trashedFolderFilter(userId));

  if (!rows.length && !trashedFolders.length) {
    return false;
  }

  if (rows.length) {
    await deleteObjects(rows.map((row) => row.storageKey));
    await db.delete(file).where(trashedFileFilter(userId));
  }

  if (trashedFolders.length) {
    await db.delete(folder).where(trashedFolderFilter(userId));
  }

  return true;
}
