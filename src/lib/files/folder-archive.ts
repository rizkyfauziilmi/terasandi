import { ZipArchive } from "archiver";
import { Readable } from "node:stream";

import {
  indexFoldersByParent,
  type FolderArchiveFile,
  type FolderRecord,
} from "@/lib/files/folder";
import { readObjectStream } from "@/lib/files/storage";

type ArchiveFolder = Pick<
  FolderRecord,
  "id" | "name" | "parentId" | "updatedAt"
>;

type FolderArchiveInput = {
  root: ArchiveFolder;
  folders: readonly ArchiveFolder[];
  files: readonly FolderArchiveFile[];
};

export type FolderArchiveEntry =
  | {
      kind: "directory";
      path: string;
      updatedAt: Date;
    }
  | {
      kind: "file";
      path: string;
      updatedAt: Date;
      storageKey: string;
    };

function zipSegment(name: string) {
  const cleaned = name.replace(/[\\/\u0000-\u001f\u007f]/g, "-").trim();

  if (!cleaned || cleaned === "." || cleaned === "..") {
    return "untitled";
  }

  return cleaned;
}

function uniqueEntryName(
  desired: string,
  used: Set<string>,
  isDirectory: boolean,
) {
  const key = desired.toLowerCase();

  if (!used.has(key)) {
    used.add(key);
    return desired;
  }

  const dot = isDirectory ? -1 : desired.lastIndexOf(".");
  const stem = dot > 0 ? desired.slice(0, dot) : desired;
  const extension = dot > 0 ? desired.slice(dot) : "";
  let suffix = 2;

  while (true) {
    const next = `${stem} (${suffix})${extension}`;

    if (!used.has(next.toLowerCase())) {
      used.add(next.toLowerCase());
      return next;
    }

    suffix++;
  }
}

export function planFolderArchiveEntries({
  root,
  folders,
  files,
}: FolderArchiveInput): FolderArchiveEntry[] {
  const rootPath = zipSegment(root.name);
  const childrenByParent = indexFoldersByParent(
    folders.filter((row) => row.id !== root.id && row.parentId !== null),
  );
  const filesByFolder = new Map<string, FolderArchiveFile[]>();

  for (const list of childrenByParent.values()) {
    list.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
  }

  for (const row of files) {
    const siblings = filesByFolder.get(row.folderId) ?? [];
    siblings.push(row);
    filesByFolder.set(row.folderId, siblings);
  }

  for (const list of filesByFolder.values()) {
    list.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
    );
  }

  const entries: FolderArchiveEntry[] = [
    {
      kind: "directory",
      path: `${rootPath}/`,
      updatedAt: new Date(root.updatedAt),
    },
  ];
  const visiting = new Set<string>();

  function addFolder(folderId: string, folderPath: string) {
    if (visiting.has(folderId)) return;

    visiting.add(folderId);
    const used = new Set<string>();

    for (const child of childrenByParent.get(folderId) ?? []) {
      const segment = uniqueEntryName(zipSegment(child.name), used, true);
      const childPath = `${folderPath}/${segment}`;

      entries.push({
        kind: "directory",
        path: `${childPath}/`,
        updatedAt: new Date(child.updatedAt),
      });
      addFolder(child.id, childPath);
    }

    for (const file of filesByFolder.get(folderId) ?? []) {
      const segment = uniqueEntryName(zipSegment(file.name), used, false);

      entries.push({
        kind: "file",
        path: `${folderPath}/${segment}`,
        updatedAt: new Date(file.updatedAt),
        storageKey: file.storageKey,
      });
    }

    visiting.delete(folderId);
  }

  addFolder(root.id, rootPath);
  return entries;
}

// Reads an object only once archiver reaches its entry, so large folders do
// not open every S3 request at the same time.
function createObjectStream(storageKey: string) {
  return Readable.from(
    (async function* () {
      const source = await readObjectStream(storageKey);

      for await (const chunk of source) {
        yield chunk;
      }
    })(),
  );
}

export function createFolderArchive(input: FolderArchiveInput) {
  const archive = new ZipArchive({ zlib: { level: 6 } });

  for (const entry of planFolderArchiveEntries(input)) {
    if (entry.kind === "directory") {
      archive.append("", {
        name: entry.path,
        type: "directory",
        date: entry.updatedAt,
      });
      continue;
    }

    archive.append(createObjectStream(entry.storageKey), {
      name: entry.path,
      date: entry.updatedAt,
    });
  }

  return archive;
}
