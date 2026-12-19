import { and, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";

import { db } from "@/db";
import { file } from "@/db/schema";
import { serializeFile, type FileRecord } from "@/lib/files/record";

// One projection, so every list row carries what FileRecord needs.
export const fileRecordColumns = {
  id: file.id,
  folderId: file.folderId,
  name: file.name,
  mimeType: file.mimeType,
  size: file.size,
  shareToken: file.shareToken,
  shareExpiresAt: file.shareExpiresAt,
  // Only the boolean leaves the database, so the hash never reaches a client.
  sharePassword: sql<boolean>`${file.sharePasswordHash} is not null`.mapWith(
    Boolean,
  ),
  starredAt: file.starredAt,
  lastViewedAt: file.lastViewedAt,
  deletedAt: file.deletedAt,
  createdAt: file.createdAt,
  updatedAt: file.updatedAt,
};

export type FileWithStorage = FileRecord & { storageKey: string };

export type SharedFileWithStorage = FileWithStorage & {
  sharePasswordHash: string | null;
};

type FileRow = Parameters<typeof serializeFile>[0];

function serializeWithStorage(
  row: FileRow & { storageKey: string },
): FileWithStorage {
  return { ...serializeFile(row), storageKey: row.storageKey };
}

export async function listFiles(
  userId: string,
  folderId: string | null = null,
): Promise<FileRecord[]> {
  const rows = await db
    .select(fileRecordColumns)
    .from(file)
    .where(
      and(
        eq(file.userId, userId),
        folderId ? eq(file.folderId, folderId) : isNull(file.folderId),
        isNull(file.deletedAt),
      ),
    )
    .orderBy(desc(file.createdAt));

  return rows.map(serializeFile);
}

export async function listTrashedFiles(userId: string): Promise<FileRecord[]> {
  const rows = await db
    .select(fileRecordColumns)
    .from(file)
    .where(
      and(
        eq(file.userId, userId),
        isNotNull(file.deletedAt),
        // Files inside a trashed folder travel with the folder entry.
        isNull(file.trashRootId),
      ),
    )
    .orderBy(desc(file.deletedAt));

  return rows.map(serializeFile);
}

export async function listSharedFiles(userId: string): Promise<FileRecord[]> {
  const rows = await db
    .select(fileRecordColumns)
    .from(file)
    .where(
      and(
        eq(file.userId, userId),
        isNotNull(file.shareToken),
        isNull(file.deletedAt),
      ),
    )
    .orderBy(desc(file.createdAt));

  return rows.map(serializeFile);
}

export async function listStarredFiles(userId: string): Promise<FileRecord[]> {
  const rows = await db
    .select(fileRecordColumns)
    .from(file)
    .where(
      and(
        eq(file.userId, userId),
        isNotNull(file.starredAt),
        isNull(file.deletedAt),
      ),
    )
    .orderBy(desc(file.starredAt));

  return rows.map(serializeFile);
}

const RECENT_FILE_LIMIT = 50;

export async function listRecentFiles(userId: string): Promise<FileRecord[]> {
  const rows = await db
    .select(fileRecordColumns)
    .from(file)
    .where(and(eq(file.userId, userId), isNull(file.deletedAt)))
    .orderBy(desc(sql`coalesce(${file.lastViewedAt}, ${file.createdAt})`))
    .limit(RECENT_FILE_LIMIT);

  return rows.map(serializeFile);
}

export async function getFileById(
  id: string,
  userId: string,
): Promise<FileWithStorage | null> {
  const [row] = await db
    .select({ ...fileRecordColumns, storageKey: file.storageKey })
    .from(file)
    .where(
      and(eq(file.id, id), eq(file.userId, userId), isNull(file.deletedAt)),
    )
    .limit(1);

  return row ? serializeWithStorage(row) : null;
}

export async function getFileByShareToken(
  token: string,
): Promise<SharedFileWithStorage | null> {
  const [row] = await db
    .select({
      ...fileRecordColumns,
      storageKey: file.storageKey,
      sharePasswordHash: file.sharePasswordHash,
    })
    .from(file)
    .where(and(eq(file.shareToken, token), isNull(file.deletedAt)))
    .limit(1);

  return row
    ? { ...serializeWithStorage(row), sharePasswordHash: row.sharePasswordHash }
    : null;
}
