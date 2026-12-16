import { eq, isNotNull, sql } from "drizzle-orm";

import { db } from "@/db";
import { file, uploadReservation, user } from "@/db/schema";
import { getStoredAppSettings } from "@/lib/settings/app-settings";

export type StorageOverview = {
  usedBytes: number;
  quotaBytes: number;
  serverFull: boolean;
};

export type UserStorageSummary = {
  userId: string;
  usedBytes: number;
  quotaBytes: number;
};

export type ServerStorageOverview = {
  usedBytes: number;
  fileBytes: number;
  trashBytes: number;
  reservedBytes: number;
  capacityBytes: number;
  maxUploadSizeBytes: number;
  remainingBytes: number | null;
  serverFull: boolean;
  totalQuotaBytes: number;
  userCount: number;
  fileCount: number;
  trashCount: number;
  reservationCount: number;
};

const SUM_FILE_BYTES = sql<string>`coalesce(sum(${file.size}), 0)::text`;
const SUM_RESERVED_BYTES = sql<string>`coalesce(sum(${uploadReservation.sizeBytes}), 0)::text`;

export async function getServerStorageOverview(): Promise<ServerStorageOverview> {
  const { storageCapacityBytes, maxUploadSizeBytes } =
    await getStoredAppSettings();
  const [[files], [trash], [reserved], [accounts], [quotas]] =
    await Promise.all([
      db
        .select({
          bytes: SUM_FILE_BYTES,
          count: sql<string>`count(*)::text`,
        })
        .from(file),
      db
        .select({
          bytes: SUM_FILE_BYTES,
          count: sql<string>`count(*)::text`,
        })
        .from(file)
        .where(isNotNull(file.deletedAt)),
      db
        .select({
          bytes: SUM_RESERVED_BYTES,
          count: sql<string>`count(*)::text`,
        })
        .from(uploadReservation)
        .where(sql`${uploadReservation.expiresAt} > now()`),
      db.select({ count: sql<string>`count(*)::text` }).from(user),
      db
        .select({
          bytes: sql<string>`coalesce(sum(${user.storageQuotaBytes}), 0)::text`,
        })
        .from(user),
    ]);

  const fileBytes = Number(files?.bytes ?? 0);
  const trashBytes = Number(trash?.bytes ?? 0);
  const reservedBytes = Number(reserved?.bytes ?? 0);
  const usedBytes = fileBytes + reservedBytes;

  return {
    usedBytes,
    fileBytes,
    trashBytes,
    reservedBytes,
    capacityBytes: storageCapacityBytes,
    maxUploadSizeBytes,
    remainingBytes:
      storageCapacityBytes > 0
        ? Math.max(0, storageCapacityBytes - usedBytes)
        : null,
    serverFull: storageCapacityBytes > 0 && usedBytes >= storageCapacityBytes,
    totalQuotaBytes: Number(quotas?.bytes ?? 0),
    userCount: Number(accounts?.count ?? 0),
    fileCount: Number(files?.count ?? 0),
    trashCount: Number(trash?.count ?? 0),
    reservationCount: Number(reserved?.count ?? 0),
  };
}

export async function getStorageOverview(
  userId: string,
): Promise<StorageOverview | null> {
  const { storageCapacityBytes } = await getStoredAppSettings();
  const [[account], [used], [serverFiles], [serverReserved]] =
    await Promise.all([
      db
        .select({ quotaBytes: user.storageQuotaBytes })
        .from(user)
        .where(eq(user.id, userId))
        .limit(1),
      db
        .select({ bytes: SUM_FILE_BYTES })
        .from(file)
        .where(eq(file.userId, userId)),
      storageCapacityBytes <= 0
        ? Promise.resolve([{ bytes: "0" }])
        : db.select({ bytes: SUM_FILE_BYTES }).from(file),
      storageCapacityBytes <= 0
        ? Promise.resolve([{ bytes: "0" }])
        : db
            .select({ bytes: SUM_RESERVED_BYTES })
            .from(uploadReservation)
            .where(sql`${uploadReservation.expiresAt} > now()`),
    ]);

  if (!account) {
    return null;
  }

  const serverUsedBytes =
    Number(serverFiles?.bytes ?? 0) + Number(serverReserved?.bytes ?? 0);

  return {
    usedBytes: Number(used?.bytes ?? 0),
    quotaBytes: account.quotaBytes,
    serverFull:
      storageCapacityBytes > 0 && serverUsedBytes >= storageCapacityBytes,
  };
}

export async function listUserStorage(): Promise<UserStorageSummary[]> {
  const rows = await db
    .select({
      userId: user.id,
      quotaBytes: user.storageQuotaBytes,
      usedBytes: SUM_FILE_BYTES,
    })
    .from(user)
    .leftJoin(file, eq(file.userId, user.id))
    .groupBy(user.id, user.storageQuotaBytes);

  return rows.map((row) => ({
    userId: row.userId,
    quotaBytes: row.quotaBytes,
    usedBytes: Number(row.usedBytes),
  }));
}
