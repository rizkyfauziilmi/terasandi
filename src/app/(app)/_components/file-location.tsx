import { FolderIcon } from "lucide-react";
import Link from "next/link";

import type { FolderRecord } from "@/lib/files/folder";

export function FileLocation({
  folderId,
  folders,
}: {
  folderId: string | null;
  folders: FolderRecord[];
}) {
  const folder = folderId
    ? folders.find((entry) => entry.id === folderId)
    : null;
  const name = folderId ? (folder?.name ?? "Open folder") : "My drive";

  return (
    <Link
      href={folderId ? `/?folder=${folderId}` : "/"}
      className="inline-flex max-w-full items-center gap-1.5 text-muted-foreground hover:text-foreground hover:underline"
      title={`Open ${name}`}
    >
      <FolderIcon className="size-3.5 shrink-0" />
      <span className="truncate">{name}</span>
    </Link>
  );
}
