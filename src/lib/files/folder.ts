import { z } from "zod";

export const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const folderNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Name is required.")
    .max(255, "Name must be at most 255 characters.")
    .refine(
      (name) =>
        name !== "." &&
        name !== ".." &&
        !/[\\/]/.test(name) &&
        !/[\u0000-\u001f\u007f]/.test(name),
      "Name cannot contain slashes or control characters.",
    ),
});

export type FolderNameValues = z.infer<typeof folderNameSchema>;

export function validateFolderName(rawName: unknown) {
  const parsed = folderNameSchema.shape.name.safeParse(rawName);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid folder name.",
    };
  }

  return { name: parsed.data };
}

export type FolderRecord = {
  id: string;
  name: string;
  parentId: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type FolderWithCount = FolderRecord & {
  fileCount: number;
};

export type FolderCrumb = {
  id: string;
  name: string;
};

export type FolderArchiveFolder = {
  id: string;
  name: string;
  parentId: string | null;
  updatedAt: Date;
};

export type FolderArchiveFile = {
  id: string;
  folderId: string;
  name: string;
  storageKey: string;
  updatedAt: Date;
};

export function serializeFolder(row: {
  id: string;
  name: string;
  parentId: string | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): FolderRecord {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parentId,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export type FolderNode = {
  id: string;
  parentId: string | null;
};

export type FlatFolderNode<T extends FolderNode = FolderNode> = {
  folder: T;
  depth: number;
};

export function indexFoldersByParent<T extends FolderNode>(
  folders: readonly T[],
): Map<string | null, T[]> {
  const childrenByParent = new Map<string | null, T[]>();

  for (const folder of folders) {
    const children = childrenByParent.get(folder.parentId) ?? [];
    children.push(folder);
    childrenByParent.set(folder.parentId, children);
  }

  return childrenByParent;
}

function indexFolders<T extends FolderNode>(folders: readonly T[]) {
  const byId = new Map<string, T>();

  for (const folder of folders) {
    if (!byId.has(folder.id)) {
      byId.set(folder.id, folder);
    }
  }

  return { byId, childrenByParent: indexFoldersByParent(folders) };
}

export function getFolderSubtree<T extends FolderNode>(
  folders: readonly T[],
  rootId: string,
): T[] {
  const { byId, childrenByParent } = indexFolders(folders);
  const subtree: T[] = [];
  const seen = new Set<string>();

  function visit(id: string) {
    if (seen.has(id)) return;

    const folder = byId.get(id);

    if (!folder) return;

    seen.add(id);
    subtree.push(folder);

    for (const child of childrenByParent.get(id) ?? []) {
      visit(child.id);
    }
  }

  visit(rootId);
  return subtree;
}

export function collectFolderSubtreeIds<T extends FolderNode>(
  folders: readonly T[],
  rootIds: readonly string[],
): Set<string> {
  const { byId, childrenByParent } = indexFolders(folders);
  const ids = new Set<string>();

  function visit(id: string) {
    if (ids.has(id) || !byId.has(id)) return;

    ids.add(id);

    for (const child of childrenByParent.get(id) ?? []) {
      visit(child.id);
    }
  }

  for (const rootId of rootIds) {
    visit(rootId);
  }

  return ids;
}

export function getFolderPath<T extends FolderNode>(
  folders: readonly T[],
  folderId: string | null,
): T[] {
  if (!folderId) return [];

  const { byId } = indexFolders(folders);
  const path: T[] = [];
  const seen = new Set<string>();
  let current = byId.get(folderId);

  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    path.unshift(current);
    current = current.parentId ? byId.get(current.parentId) : undefined;
  }

  return path;
}

export function getFolderAncestors<T extends FolderNode>(
  folders: readonly T[],
  folderId: string,
): T[] {
  return getFolderPath(folders, folderId).slice(0, -1);
}

export function isFolderDescendant<T extends FolderNode>(
  folders: readonly T[],
  folderId: string,
  ancestorId: string,
): boolean {
  if (folderId === ancestorId) return false;

  return getFolderAncestors(folders, folderId).some(
    (folder) => folder.id === ancestorId,
  );
}

export function getTopMostFolderIds<T extends FolderNode>(
  folders: readonly T[],
  ids: readonly string[],
): string[] {
  const { byId } = indexFolders(folders);
  const selected = new Set(ids);
  const roots: string[] = [];
  const seenRoots = new Set<string>();

  for (const id of ids) {
    if (seenRoots.has(id) || !selected.has(id) || !byId.has(id)) continue;

    let hasSelectedAncestor = false;
    const visited = new Set<string>();
    let parentId = byId.get(id)?.parentId ?? null;

    while (parentId && !visited.has(parentId)) {
      if (selected.has(parentId)) {
        hasSelectedAncestor = true;
        break;
      }

      visited.add(parentId);
      parentId = byId.get(parentId)?.parentId ?? null;
    }

    if (!hasSelectedAncestor) {
      roots.push(id);
      seenRoots.add(id);
    }
  }

  return roots;
}

export function flattenFolderTree<T extends FolderNode>(
  folders: readonly T[],
  options: {
    excludedIds?: ReadonlySet<string>;
    omittedIds?: ReadonlySet<string>;
    rootParentId?: string | null;
  } = {},
): FlatFolderNode<T>[] {
  const { childrenByParent } = indexFolders(folders);
  const {
    excludedIds = new Set<string>(),
    omittedIds = new Set<string>(),
    rootParentId = null,
  } = options;
  const flattened: FlatFolderNode<T>[] = [];
  const seen = new Set<string>();

  function visit(parentId: string | null, depth: number) {
    for (const folder of childrenByParent.get(parentId) ?? []) {
      if (seen.has(folder.id) || excludedIds.has(folder.id)) continue;

      seen.add(folder.id);

      if (!omittedIds.has(folder.id)) {
        flattened.push({ folder, depth });
      }

      visit(folder.id, depth + 1);
    }
  }

  visit(rootParentId, 0);
  return flattened;
}

export function countFolderFiles(
  folders: readonly FolderNode[],
  directCounts: ReadonlyMap<string, number>,
): Map<string, number> {
  const { childrenByParent } = indexFolders(folders);
  const totals = new Map<string, number>();

  function totalFiles(folderId: string, visiting: Set<string>): number {
    const cached = totals.get(folderId);

    if (cached !== undefined) return cached;
    if (visiting.has(folderId)) return 0;

    visiting.add(folderId);
    let total = directCounts.get(folderId) ?? 0;

    for (const child of childrenByParent.get(folderId) ?? []) {
      total += totalFiles(child.id, visiting);
    }

    visiting.delete(folderId);
    totals.set(folderId, total);
    return total;
  }

  for (const folder of folders) {
    totalFiles(folder.id, new Set());
  }

  return totals;
}
