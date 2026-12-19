import { and, asc, eq, ilike, isNull } from "drizzle-orm";

import { db } from "@/db";
import { file, folder } from "@/db/schema";
import {
  serializeFolder,
  type FolderCrumb,
  type FolderRecord,
} from "@/lib/files/folder";
import { serializeFile, type FileRecord } from "@/lib/files/record";

import { fileRecordColumns } from "./file";
import { folderRecordColumns } from "./folder";

const SEARCH_LIMIT = 50;
const SEARCH_QUERY_MAX = 255;

export type SearchFolderResult = {
  record: FolderRecord;
  path: FolderCrumb[];
};

export type SearchFileResult = {
  record: FileRecord;
  path: FolderCrumb[];
};

export type SearchResults = {
  folders: SearchFolderResult[];
  files: SearchFileResult[];
};

function escapeLike(value: string) {
  return value.replace(/[\\%_]/g, "\\$&");
}

export async function searchDrive(
  userId: string,
  rawQuery: string,
): Promise<SearchResults> {
  const query = rawQuery.trim().slice(0, SEARCH_QUERY_MAX);

  if (!query) {
    return { folders: [], files: [] };
  }

  const pattern = `%${escapeLike(query)}%`;
  const [folderRows, fileRows, activeFolders] = await Promise.all([
    db
      .select(folderRecordColumns)
      .from(folder)
      .where(
        and(
          eq(folder.userId, userId),
          isNull(folder.deletedAt),
          ilike(folder.name, pattern),
        ),
      )
      .orderBy(asc(folder.name))
      .limit(SEARCH_LIMIT),
    db
      .select(fileRecordColumns)
      .from(file)
      .where(
        and(
          eq(file.userId, userId),
          isNull(file.deletedAt),
          ilike(file.name, pattern),
        ),
      )
      .orderBy(asc(file.name))
      .limit(SEARCH_LIMIT),
    db
      .select({ id: folder.id, name: folder.name, parentId: folder.parentId })
      .from(folder)
      .where(and(eq(folder.userId, userId), isNull(folder.deletedAt))),
  ]);
  const folderById = new Map(activeFolders.map((row) => [row.id, row]));

  function pathFor(folderId: string | null) {
    const path: FolderCrumb[] = [];
    const seen = new Set<string>();
    let currentId = folderId;

    while (currentId && !seen.has(currentId)) {
      seen.add(currentId);

      const row = folderById.get(currentId);

      if (!row) break;

      path.unshift({ id: row.id, name: row.name });
      currentId = row.parentId;
    }

    return path;
  }

  return {
    folders: folderRows.map((row) => ({
      record: serializeFolder(row),
      path: pathFor(row.parentId),
    })),
    files: fileRows.map((row) => ({
      record: serializeFile(row),
      path: pathFor(row.folderId),
    })),
  };
}
