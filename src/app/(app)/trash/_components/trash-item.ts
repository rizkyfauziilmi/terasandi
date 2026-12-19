import type { FolderRecord } from "@/lib/files/folder";
import type { FileRecord } from "@/lib/files/record";

export type TrashItem =
  | { kind: "folder"; record: FolderRecord }
  | { kind: "file"; record: FileRecord };

export function trashRowId(item: TrashItem) {
  return `${item.kind}:${item.record.id}`;
}
