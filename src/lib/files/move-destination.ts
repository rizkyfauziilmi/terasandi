import {
  collectFolderSubtreeIds,
  flattenFolderTree,
  getFolderAncestors,
  getFolderPath,
  type FolderNode,
} from "@/lib/files/folder";

export type MoveDestinationOption = {
  id: string;
  name: string;
  depth: number;
};

export type MoveDestinations = {
  excludedIds: Set<string>;
  options: MoveDestinationOption[];
  rootSelectable: boolean;
  defaultTarget: string | null;
  hasDestinations: boolean;
};

export function getMoveDestinations<T extends FolderNode & { name: string }>(
  folders: readonly T[],
  movedFolderIds: readonly string[],
  currentFolderId: string | null,
): MoveDestinations {
  const excludedIds = collectFolderSubtreeIds(folders, movedFolderIds);
  const options = flattenFolderTree(folders, {
    excludedIds,
    omittedIds: currentFolderId ? new Set([currentFolderId]) : undefined,
  }).map(({ folder, depth }) => ({
    id: folder.id,
    name: folder.name,
    depth,
  }));
  const rootSelectable = currentFolderId !== null;
  const hasDestinations = rootSelectable || options.length > 0;

  return {
    excludedIds,
    options,
    rootSelectable,
    defaultTarget: rootSelectable ? null : (options[0]?.id ?? null),
    hasDestinations,
  };
}

export function canMoveToFolder<T extends FolderNode>(
  folders: readonly T[],
  movedFolderIds: readonly string[],
  targetFolderId: string | null,
  currentFolderId: string | null,
): boolean {
  if (targetFolderId === null) return currentFolderId !== null;
  if (targetFolderId === currentFolderId) return false;
  if (!folders.some((folder) => folder.id === targetFolderId)) return false;

  return !collectFolderSubtreeIds(folders, movedFolderIds).has(targetFolderId);
}

export function validateMoveTarget<T extends FolderNode>(
  folders: readonly T[],
  movedFolderIds: readonly string[],
  targetFolderId: string | null,
): string | null {
  let targetPath: T[] = [];

  if (targetFolderId !== null) {
    targetPath = getFolderPath(folders, targetFolderId);

    if (!targetPath.length) {
      return "Folder not found";
    }
  }

  const selectedFolders = new Set(movedFolderIds);

  for (const folderId of movedFolderIds) {
    if (
      getFolderAncestors(folders, folderId).some((folder) =>
        selectedFolders.has(folder.id),
      )
    ) {
      return "Cannot move a folder and its subfolder together.";
    }
  }

  if (targetPath.some((folder) => selectedFolders.has(folder.id))) {
    return "Cannot move a folder into itself or its subfolder.";
  }

  return null;
}
