"use server";

import { randomBytes } from "node:crypto";
import { and, eq, gt, isNotNull, isNull, lt, sql } from "drizzle-orm";
import { fileTypeFromBuffer } from "file-type";
import { isBinaryFile } from "isbinaryfile";
import { revalidatePath } from "next/cache";

import { db } from "@/db";
import { file, uploadReservation, user } from "@/db/schema";
import { requireUser } from "@/lib/auth/session";
import { fileRecordColumns, getFileById } from "@/lib/queries/file";
import {
  extensionOf,
  formatBytes,
  readResponse,
  safeMimeType,
  serializeFile,
  SHARE_EXPIRY_OPTIONS,
  SHARE_PASSWORD_MAX,
  SHARE_PASSWORD_MIN,
  type FileRecord,
} from "@/lib/files/record";
import { sanitizeFileName } from "@/lib/files/sanitize";
import { getStoredAppSettings } from "@/lib/settings/app-settings";
import { hashSharePassword } from "@/lib/files/share-access";
import {
  createReadUrl,
  createUploadUrl,
  deleteObject,
  ensureBucket,
  objectSize,
  readObjectHead,
  UPLOAD_URL_TTL_SECONDS,
} from "@/lib/files/storage";

const FILE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SNIFF_BYTES = 4100;
const STORAGE_CAPACITY_LOCK_ID = 786274911;
const UPLOAD_RESERVATION_TTL_MS = (UPLOAD_URL_TTL_SECONDS + 5 * 60) * 1000;

// Storage infers the object's content type from the key's extension, so keep
// it: without one every object is stored as application/octet-stream.
function storageKeyFor(userId: string, id: string, name: string) {
  const extension = extensionOf(name)
    ?.replace(/[^a-z0-9]/g, "")
    .slice(0, 10);

  return extension ? `${userId}/${id}.${extension}` : `${userId}/${id}`;
}

async function currentUserId() {
  const user = await requireUser();

  return user?.id ?? null;
}

function revalidateFilePages(id?: string) {
  revalidatePath("/");
  revalidatePath("/shared");
  revalidatePath("/starred");
  revalidatePath("/recent");
  revalidatePath("/trash");
  revalidatePath("/dashboard");

  if (id) {
    revalidatePath(`/files/${id}/preview`);
  }
}

// Minted on click, so an old link cannot be replayed after the owner signs out
// and the URL never travels with the list.
export async function createDownloadUrl(
  id: string,
): Promise<{ error?: string; url?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const row = await getFileById(id, userId);

  if (!row) {
    return { error: "File not found" };
  }

  return {
    url: await createReadUrl(
      row.storageKey,
      readResponse(row.mimeType, row.name, false),
    ),
  };
}

// Releases a reservation after a failed upload so a retry is not blocked by it.
async function deleteReservation(userId: string, id: string) {
  await db
    .delete(uploadReservation)
    .where(
      and(eq(uploadReservation.id, id), eq(uploadReservation.userId, userId)),
    )
    .catch(() => {});
}

// Keep the object when a concurrent completeUpload already saved the file row.
async function cleanupFailedUpload(
  userId: string,
  id: string,
  storageKey: string,
) {
  const [saved] = await db
    .select({ id: file.id })
    .from(file)
    .where(and(eq(file.id, id), eq(file.userId, userId)))
    .limit(1);

  if (!saved) {
    await deleteObject(storageKey).catch(() => {});
  }

  await deleteReservation(userId, id);
}

// Step 1 of an upload: lock the quota budget, reserve the declared size, then
// hand the browser a presigned POST whose policy cannot exceed that size.
export async function createUpload(input: {
  name: string;
  size: number;
}): Promise<{
  error?: string;
  id?: string;
  name?: string;
  url?: string;
  fields?: Record<string, string>;
}> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  if (!Number.isSafeInteger(input.size) || input.size < 1) {
    return { error: "No file provided" };
  }

  const { maxUploadSizeBytes, storageCapacityBytes } =
    await getStoredAppSettings();

  if (input.size > maxUploadSizeBytes) {
    return { error: `File is larger than ${formatBytes(maxUploadSizeBytes)}` };
  }

  const id = crypto.randomUUID();
  const name = sanitizeFileName(input.name);
  const storageKey = storageKeyFor(userId, id, name);

  await ensureBucket();

  const reserved = await db.transaction(async (tx) => {
    if (storageCapacityBytes > 0) {
      await tx.execute(
        sql`select pg_advisory_xact_lock(${STORAGE_CAPACITY_LOCK_ID})`,
      );
    }

    const [account] = await tx
      .select({ quotaBytes: user.storageQuotaBytes })
      .from(user)
      .where(eq(user.id, userId))
      .for("update");

    if (!account) {
      return { error: "Account not found", expiredKeys: [] };
    }

    const now = new Date();
    const expired = await tx
      .delete(uploadReservation)
      .where(lt(uploadReservation.expiresAt, now))
      .returning({ storageKey: uploadReservation.storageKey });
    const expiredKeys = expired.map((row) => row.storageKey);

    const [usedRow] = await tx
      .select({ bytes: sql<string>`coalesce(sum(${file.size}), 0)::text` })
      .from(file)
      .where(eq(file.userId, userId));
    const [reservedRow] = await tx
      .select({
        bytes: sql<string>`coalesce(sum(${uploadReservation.sizeBytes}), 0)::text`,
      })
      .from(uploadReservation)
      .where(
        and(
          eq(uploadReservation.userId, userId),
          gt(uploadReservation.expiresAt, now),
        ),
      );

    const usedByUser =
      Number(usedRow?.bytes ?? 0) + Number(reservedRow?.bytes ?? 0);

    if (usedByUser + input.size > account.quotaBytes) {
      const available = Math.max(0, account.quotaBytes - usedByUser);
      return {
        error: `Storage quota exceeded. ${formatBytes(available)} available.`,
        expiredKeys,
      };
    }

    if (storageCapacityBytes > 0) {
      const [serverFiles] = await tx
        .select({ bytes: sql<string>`coalesce(sum(${file.size}), 0)::text` })
        .from(file);
      const [serverReserved] = await tx
        .select({
          bytes: sql<string>`coalesce(sum(${uploadReservation.sizeBytes}), 0)::text`,
        })
        .from(uploadReservation)
        .where(gt(uploadReservation.expiresAt, now));
      const serverUsed =
        Number(serverFiles?.bytes ?? 0) + Number(serverReserved?.bytes ?? 0);

      if (serverUsed + input.size > storageCapacityBytes) {
        return { error: "Server storage is full.", expiredKeys };
      }
    }

    await tx.insert(uploadReservation).values({
      id,
      userId,
      sizeBytes: input.size,
      storageKey,
      expiresAt: new Date(now.getTime() + UPLOAD_RESERVATION_TTL_MS),
    });

    return { expiredKeys };
  });

  // Delete expired objects after commit: an expired upload can no longer be
  // completed, so its bytes are untracked and must not linger on disk.
  await Promise.all(
    reserved.expiredKeys.map((key) => deleteObject(key).catch(() => {})),
  );

  revalidatePath("/dashboard");

  if (reserved.error) {
    return { error: reserved.error };
  }

  try {
    const { url, fields } = await createUploadUrl(storageKey, input.size);
    return { id, name, url, fields };
  } catch {
    await deleteReservation(userId, id);
    return { error: "Could not start upload." };
  }
}

export async function cancelUpload(id: string): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  if (!FILE_ID.test(id)) {
    return {};
  }

  await deleteReservation(userId, id);
  revalidatePath("/", "layout");
  return {};
}

// Step 2: the object exists, so verify it and record metadata. The type comes
// from the bytes, never from the browser: known formats use file-type, unknown
// ones fall back to text/plain or application/octet-stream.
export async function completeUpload(input: {
  id: string;
  name: string;
}): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  if (!FILE_ID.test(input.id)) {
    return { error: "Upload not found" };
  }

  const [existing] = await db
    .select({ id: file.id })
    .from(file)
    .where(and(eq(file.id, input.id), eq(file.userId, userId)))
    .limit(1);

  if (existing) {
    return {};
  }

  const name = sanitizeFileName(input.name);
  const storageKey = storageKeyFor(userId, input.id, name);
  const size = await objectSize(storageKey);

  if (size === null || size < 1) {
    await deleteReservation(userId, input.id);
    return { error: "Upload not found" };
  }

  const { maxUploadSizeBytes } = await getStoredAppSettings();

  if (size > maxUploadSizeBytes) {
    await cleanupFailedUpload(userId, input.id, storageKey);
    return { error: `File is larger than ${formatBytes(maxUploadSizeBytes)}` };
  }

  const head = await readObjectHead(storageKey, SNIFF_BYTES).catch(() => null);
  const detected = head && (await fileTypeFromBuffer(head));
  const mimeType = detected
    ? safeMimeType(detected.mime)
    : head && !(await isBinaryFile(Buffer.from(head)))
      ? "text/plain"
      : "application/octet-stream";

  try {
    const saved = await db.transaction(async (tx) => {
      const now = new Date();
      const [reservation] = await tx
        .select({
          sizeBytes: uploadReservation.sizeBytes,
          expiresAt: uploadReservation.expiresAt,
        })
        .from(uploadReservation)
        .where(
          and(
            eq(uploadReservation.id, input.id),
            eq(uploadReservation.userId, userId),
          ),
        )
        .for("update");

      if (!reservation || reservation.expiresAt <= now) {
        return { error: "Upload expired. Try again." };
      }

      if (size > reservation.sizeBytes) {
        return { error: "File changed during upload." };
      }

      const [inserted] = await tx
        .insert(file)
        .values({
          id: input.id,
          userId,
          name,
          mimeType,
          size,
          storageKey,
          lastViewedAt: now,
        })
        .onConflictDoNothing()
        .returning({ id: file.id });

      if (!inserted) {
        return { error: "Could not save upload." };
      }

      await tx
        .delete(uploadReservation)
        .where(eq(uploadReservation.id, input.id));

      return {};
    });

    if (saved.error) {
      await cleanupFailedUpload(userId, input.id, storageKey);
      return saved;
    }
  } catch {
    // The bytes are already in storage; remove them so a failed upload does
    // not leave an object nobody can see or delete.
    await cleanupFailedUpload(userId, input.id, storageKey);
    return { error: "Could not save upload." };
  }

  revalidatePath("/");
  revalidatePath("/recent");
  revalidatePath("/", "layout");

  return {};
}

export async function renameFile(
  id: string,
  rawName: string,
): Promise<{ error?: string; file?: FileRecord }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const name = rawName.trim();

  if (!name) {
    return { error: "Name is required" };
  }

  const sanitized = sanitizeFileName(name);

  const [row] = await db
    .update(file)
    .set({ name: sanitized })
    .where(
      and(eq(file.id, id), eq(file.userId, userId), isNull(file.deletedAt)),
    )
    .returning(fileRecordColumns);

  if (!row) {
    return { error: "File not found" };
  }

  revalidateFilePages(id);

  return { file: serializeFile(row) };
}

export async function setStarred(
  id: string,
  starred: boolean,
): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const [row] = await db
    .update(file)
    .set({ starredAt: starred ? new Date() : null })
    .where(and(eq(file.id, id), eq(file.userId, userId)))
    .returning({ id: file.id });

  if (!row) {
    return { error: "File not found" };
  }

  revalidatePath("/");
  revalidatePath("/starred");
  revalidatePath(`/files/${id}/preview`);

  return {};
}

// Marks a file as opened. Recency is not critical, so failures stay silent.
export async function markFileViewed(id: string): Promise<void> {
  const userId = await currentUserId();

  if (!userId || !FILE_ID.test(id)) {
    return;
  }

  await db
    .update(file)
    // Keep updatedAt as-is: $onUpdate would otherwise mark the file as modified.
    .set({ lastViewedAt: new Date(), updatedAt: file.updatedAt })
    .where(
      and(eq(file.id, id), eq(file.userId, userId), isNull(file.deletedAt)),
    );

  revalidatePath("/recent");
}

// Creates the public token on first share and keeps it afterwards, so changing
// the expiry does not break links already sent out.
export async function setShareLink(
  id: string,
  expiresInDays: number | null,
): Promise<{ error?: string; token?: string; expiresAt?: string | null }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  if (
    expiresInDays !== null &&
    !SHARE_EXPIRY_OPTIONS.some((option) => option.days === expiresInDays)
  ) {
    return { error: "Invalid expiry" };
  }

  const owner = and(eq(file.id, id), eq(file.userId, userId));
  const row = await getFileById(id, userId);

  if (!row) {
    return { error: "File not found" };
  }

  const token = row.shareToken ?? randomBytes(24).toString("base64url");
  const expiresAt =
    expiresInDays === null
      ? null
      : new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);

  await db
    .update(file)
    .set({ shareToken: token, shareExpiresAt: expiresAt })
    .where(owner);

  revalidatePath("/");
  revalidatePath("/shared");
  revalidatePath(`/files/${id}/preview`);

  return { token, expiresAt: expiresAt?.toISOString() ?? null };
}

// Sets or clears the extra password a shared link asks for. A link must exist
// first, because the password only guards an already-public URL.
export async function setSharePassword(
  id: string,
  password: string | null,
): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  if (
    password !== null &&
    (password.length < SHARE_PASSWORD_MIN ||
      password.length > SHARE_PASSWORD_MAX)
  ) {
    return {
      error: `Password must be ${SHARE_PASSWORD_MIN}-${SHARE_PASSWORD_MAX} characters.`,
    };
  }

  const row = await getFileById(id, userId);

  if (!row) {
    return { error: "File not found" };
  }

  if (!row.shareToken) {
    return { error: "Create a link before adding a password." };
  }

  await db
    .update(file)
    .set({
      sharePasswordHash:
        password === null ? null : await hashSharePassword(password),
    })
    .where(and(eq(file.id, id), eq(file.userId, userId)));

  revalidatePath("/shared");
  revalidatePath(`/files/${id}/preview`);

  return {};
}

export async function revokeShare(id: string): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const [row] = await db
    .update(file)
    .set({ shareToken: null, shareExpiresAt: null, sharePasswordHash: null })
    .where(and(eq(file.id, id), eq(file.userId, userId)))
    .returning({ id: file.id });

  if (!row) {
    return { error: "File not found" };
  }

  revalidatePath("/");
  revalidatePath("/shared");
  revalidatePath(`/files/${id}/preview`);

  return {};
}

// Soft delete: the row and its bytes stay, but every active view hides it. The
// share token is revoked so a trashed file cannot be opened by an old link.
export async function trashFile(id: string): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const [row] = await db
    .update(file)
    .set({
      deletedAt: new Date(),
      shareToken: null,
      shareExpiresAt: null,
      sharePasswordHash: null,
    })
    .where(
      and(eq(file.id, id), eq(file.userId, userId), isNull(file.deletedAt)),
    )
    .returning({ id: file.id });

  if (!row) {
    return { error: "File not found" };
  }

  revalidateFilePages(id);

  return {};
}

export async function restoreFile(id: string): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const [row] = await db
    .update(file)
    .set({ deletedAt: null })
    .where(
      and(eq(file.id, id), eq(file.userId, userId), isNotNull(file.deletedAt)),
    )
    .returning({ id: file.id });

  if (!row) {
    return { error: "File not found" };
  }

  revalidateFilePages(id);

  return {};
}

// Only rows already in the trash can be purged, so an id alone cannot skip it.
export async function deleteFileForever(
  id: string,
): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const [row] = await db
    .select({ storageKey: file.storageKey })
    .from(file)
    .where(
      and(eq(file.id, id), eq(file.userId, userId), isNotNull(file.deletedAt)),
    )
    .limit(1);

  if (!row) {
    return { error: "File is not in the trash" };
  }

  // Object delete is idempotent, so a retry after a failed row delete is safe.
  await deleteObject(row.storageKey);
  await db.delete(file).where(and(eq(file.id, id), eq(file.userId, userId)));

  revalidateFilePages(id);
  revalidatePath("/", "layout");

  return {};
}

export async function emptyTrash(): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const rows = await db
    .select({ storageKey: file.storageKey })
    .from(file)
    .where(and(eq(file.userId, userId), isNotNull(file.deletedAt)));

  if (!rows.length) {
    return {};
  }

  for (const row of rows) {
    await deleteObject(row.storageKey);
  }

  await db
    .delete(file)
    .where(and(eq(file.userId, userId), isNotNull(file.deletedAt)));

  revalidateFilePages();
  revalidatePath("/", "layout");

  return {};
}
