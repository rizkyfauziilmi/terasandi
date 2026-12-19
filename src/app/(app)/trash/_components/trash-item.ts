import type { FolderRecord } from "@/lib/files/folder";
import type { FileRecord } from "@/lib/files/record";

export type TrashItem =
  | { kind: "folder"; record: FolderRecord }
  | { kind: "file"; record: FileRecord };

export function trashRowId(item: TrashItem) {
  return `${item.kind}:${item.record.id}`;
}

export function splitTrashItems(items: readonly TrashItem[]) {
  const fileIds: string[] = [];
  const folderIds: string[] = [];

  for (const item of items) {
    (item.kind === "file" ? fileIds : folderIds).push(item.record.id);
  }

  return { fileIds, folderIds };
}

export function reconcileTrashItems(
  targets: readonly TrashItem[],
  resolvedIds: readonly string[],
) {
  const resolved = new Set(resolvedIds);

  return targets.filter((item) => resolved.has(item.record.id));
}
