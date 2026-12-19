import { ZipArchive } from "archiver";
import { Readable } from "node:stream";

import type {
  FolderArchiveFile,
  FolderArchiveFolder,
} from "@/lib/files/folder";
import { readObjectStream } from "@/lib/files/storage";

type FolderArchiveInput = {
  root: FolderArchiveFolder;
  folders: FolderArchiveFolder[];
  files: FolderArchiveFile[];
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

export function createFolderArchive({
  root,
  folders,
  files,
}: FolderArchiveInput) {
  const archive = new ZipArchive({ zlib: { level: 6 } });
  const rootPath = zipSegment(root.name);
  const childrenByParent = new Map<string, FolderArchiveFolder[]>();
  const filesByFolder = new Map<string, FolderArchiveFile[]>();

  for (const row of folders) {
    if (row.id === root.id || !row.parentId) continue;

    const children = childrenByParent.get(row.parentId) ?? [];
    children.push(row);
    childrenByParent.set(row.parentId, children);
  }

  for (const list of childrenByParent.values()) {
    list.sort((a, b) =>
      a.name.localeCompare(b.name, undefined, {
        numeric: true,
        sensitivity: "base",
      }),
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

  archive.append("", {
    name: `${rootPath}/`,
    type: "directory",
    date: root.updatedAt,
  });

  const visiting = new Set<string>();

  function addFolder(folderId: string, folderPath: string) {
    if (visiting.has(folderId)) return;

    visiting.add(folderId);
    const used = new Set<string>();

    for (const child of childrenByParent.get(folderId) ?? []) {
      const segment = uniqueEntryName(zipSegment(child.name), used, true);
      const childPath = `${folderPath}/${segment}`;

      archive.append("", {
        name: `${childPath}/`,
        type: "directory",
        date: child.updatedAt,
      });
      addFolder(child.id, childPath);
    }

    for (const file of filesByFolder.get(folderId) ?? []) {
      const segment = uniqueEntryName(zipSegment(file.name), used, false);

      archive.append(createObjectStream(file.storageKey), {
        name: `${folderPath}/${segment}`,
        date: file.updatedAt,
      });
    }

    visiting.delete(folderId);
  }

  addFolder(root.id, rootPath);
  return archive;
}
