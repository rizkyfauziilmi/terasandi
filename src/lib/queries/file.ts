import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";

import { db } from "@/db";
import { file } from "@/db/schema";
import { serializeFile, type FileRecord } from "@/lib/files/record";

// One projection, so every list row carries what FileRecord needs.
export const fileRecordColumns = {
  id: file.id,
  name: file.name,
  mimeType: file.mimeType,
  size: file.size,
  shareToken: file.shareToken,
  shareExpiresAt: file.shareExpiresAt,
  starredAt: file.starredAt,
  deletedAt: file.deletedAt,
  createdAt: file.createdAt,
  updatedAt: file.updatedAt,
};

export type FileWithStorage = FileRecord & { storageKey: string };

type FileRow = Parameters<typeof serializeFile>[0];

function serializeWithStorage(
  row: FileRow & { storageKey: string },
): FileWithStorage {
  return { ...serializeFile(row), storageKey: row.storageKey };
}

export async function listFiles(userId: string): Promise<FileRecord[]> {
  const rows = await db
    .select(fileRecordColumns)
    .from(file)
    .where(and(eq(file.userId, userId), isNull(file.deletedAt)))
    .orderBy(desc(file.createdAt));

  return rows.map(serializeFile);
}

export async function listTrashedFiles(userId: string): Promise<FileRecord[]> {
  const rows = await db
    .select(fileRecordColumns)
    .from(file)
    .where(and(eq(file.userId, userId), isNotNull(file.deletedAt)))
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
): Promise<FileWithStorage | null> {
  const [row] = await db
    .select({ ...fileRecordColumns, storageKey: file.storageKey })
    .from(file)
    .where(and(eq(file.shareToken, token), isNull(file.deletedAt)))
    .limit(1);

  return row ? serializeWithStorage(row) : null;
}
