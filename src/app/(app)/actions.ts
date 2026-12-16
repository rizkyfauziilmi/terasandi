"use server";

import { randomBytes } from "node:crypto";
import { and, eq, isNotNull, isNull } from "drizzle-orm";
import { fileTypeFromBuffer } from "file-type";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { db } from "@/db";
import { file } from "@/db/schema";
import { auth } from "@/lib/auth/server";
import { fileRecordColumns, getFileById } from "@/lib/queries/file";
import {
  FILE_MAX_SIZE_BYTES,
  FILE_MAX_SIZE_MB,
  extensionOf,
  readResponse,
  safeMimeType,
  sanitizeFileName,
  serializeFile,
  SHARE_EXPIRY_OPTIONS,
  SHARE_PASSWORD_MAX,
  SHARE_PASSWORD_MIN,
  type FileRecord,
} from "@/lib/files/record";
import { hashSharePassword } from "@/lib/files/share-access";
import {
  createReadUrl,
  createUploadUrl,
  deleteObject,
  ensureBucket,
  objectSize,
  readObjectHead,
} from "@/lib/files/storage";

const FILE_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const SNIFF_BYTES = 4100;

// Storage infers the object's content type from the key's extension, so keep
// it: without one every object is stored as application/octet-stream.
function storageKeyFor(userId: string, id: string, name: string) {
  const extension = extensionOf(name)
    ?.replace(/[^a-z0-9]/g, "")
    .slice(0, 10);

  return extension ? `${userId}/${id}.${extension}` : `${userId}/${id}`;
}

async function currentUserId() {
  const session = await auth.api.getSession({ headers: await headers() });

  return session?.user.id ?? null;
}

function revalidateFilePages(id?: string) {
  revalidatePath("/");
  revalidatePath("/shared");
  revalidatePath("/starred");
  revalidatePath("/recent");
  revalidatePath("/trash");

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

// Step 1 of an upload: hand the browser a presigned POST so the bytes go
// straight to storage. The size limit is part of the signed policy.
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

  if (!Number.isFinite(input.size) || input.size < 1) {
    return { error: "No file provided" };
  }

  if (input.size > FILE_MAX_SIZE_BYTES) {
    return { error: `File is larger than ${FILE_MAX_SIZE_MB} MB` };
  }

  const id = crypto.randomUUID();
  const name = sanitizeFileName(input.name);

  await ensureBucket();
  const { url, fields } = await createUploadUrl(
    storageKeyFor(userId, id, name),
    FILE_MAX_SIZE_BYTES,
  );

  return { id, name, url, fields };
}

// Step 2: the object exists, so verify it and record metadata. The type comes
// from the bytes, never from the browser.
export async function completeUpload(input: {
  id: string;
  name: string;
  type?: string;
}): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  if (!FILE_ID.test(input.id)) {
    return { error: "Upload not found" };
  }

  const name = sanitizeFileName(input.name);
  const storageKey = storageKeyFor(userId, input.id, name);
  const size = await objectSize(storageKey);

  if (size === null || size < 1) {
    return { error: "Upload not found" };
  }

  if (size > FILE_MAX_SIZE_BYTES) {
    await deleteObject(storageKey);
    return { error: `File is larger than ${FILE_MAX_SIZE_MB} MB` };
  }

  const head = await readObjectHead(storageKey, SNIFF_BYTES).catch(() => null);
  const detected = head && (await fileTypeFromBuffer(head));
  const mimeType = safeMimeType(
    detected?.mime || input.type || "application/octet-stream",
  );

  try {
    await db
      .insert(file)
      .values({
        id: input.id,
        userId,
        name,
        mimeType,
        size,
        storageKey,
        lastViewedAt: new Date(),
      })
      .onConflictDoNothing();
  } catch {
    // The bytes are already in storage; remove them so a failed upload does
    // not leave an object nobody can see or delete.
    await deleteObject(storageKey).catch(() => {});
    return { error: "Could not save upload." };
  }

  revalidatePath("/");
  revalidatePath("/recent");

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
    .where(and(eq(file.id, id), eq(file.userId, userId)))
    .returning(fileRecordColumns);

  if (!row) {
    return { error: "File not found" };
  }

  revalidatePath("/");
  revalidatePath("/shared");
  revalidatePath("/starred");
  revalidatePath("/recent");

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

  return {};
}
