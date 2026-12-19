import type { FolderRecord, FolderWithCount } from "@/lib/files/folder";
import type { FileRecord } from "@/lib/files/record";

export type DriveItem =
  | { kind: "folder"; record: FolderWithCount }
  | { kind: "file"; record: FileRecord };

export type DriveItemTarget = {
  id: string;
  name: string;
  kind: "file" | "folder";
};

export function driveItemTarget(item: DriveItem): DriveItemTarget {
  return { id: item.record.id, name: item.record.name, kind: item.kind };
}

// Selected folders and everything below them, which cannot be move targets.
export function collectExcludedFolderIds(
  folders: Pick<FolderRecord, "id" | "parentId">[],
  folderIds: string[],
) {
  const childrenByParent = new Map<string, string[]>();

  for (const folder of folders) {
    if (!folder.parentId) continue;

    const children = childrenByParent.get(folder.parentId) ?? [];
    children.push(folder.id);
    childrenByParent.set(folder.parentId, children);
  }

  const excluded = new Set<string>();
  const queue = [...folderIds];

  while (queue.length) {
    const id = queue.pop();

    if (!id || excluded.has(id)) continue;

    excluded.add(id);
    queue.push(...(childrenByParent.get(id) ?? []));
  }

  return excluded;
}
