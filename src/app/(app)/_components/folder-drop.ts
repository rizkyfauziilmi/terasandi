const FOLDER_DROP_PREFIX = "folder-drop:";

export function folderDroppableId(folderId: string | null) {
  return `${FOLDER_DROP_PREFIX}${folderId ?? "root"}`;
}

export function parseFolderDroppableId(id: string): string | null | undefined {
  if (!id.startsWith(FOLDER_DROP_PREFIX)) return undefined;

  const value = id.slice(FOLDER_DROP_PREFIX.length);

  return value === "root" ? null : value;
}
