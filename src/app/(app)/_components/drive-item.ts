import type { FolderWithCount } from "@/lib/files/folder";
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
