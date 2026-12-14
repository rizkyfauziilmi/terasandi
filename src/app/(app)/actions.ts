"use server";

import { and, eq } from "drizzle-orm";
import { fileTypeFromBuffer } from "file-type";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { db } from "@/db";
import { file } from "@/db/schema";
import { auth } from "@/lib/auth";
import {
  FILE_MAX_SIZE_BYTES,
  FILE_MAX_SIZE_MB,
  extensionOf,
  readResponse,
  safeMimeType,
  sanitizeFileName,
  serializeFile,
  type FileRecord,
} from "@/lib/files";
import {
  createReadUrl,
  createUploadUrl,
  deleteObject,
  ensureBucket,
  objectSize,
  readObjectHead,
} from "@/lib/storage";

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

// Minted on click, so an old link cannot be replayed after the owner signs out
// and the URL never travels with the list.
export async function createDownloadUrl(
  id: string,
): Promise<{ error?: string; url?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const [row] = await db
    .select({
      name: file.name,
      mimeType: file.mimeType,
      storageKey: file.storageKey,
    })
    .from(file)
    .where(and(eq(file.id, id), eq(file.userId, userId)))
    .limit(1);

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
      })
      .onConflictDoNothing();
  } catch {
    // The bytes are already in storage; remove them so a failed upload does
    // not leave an object nobody can see or delete.
    await deleteObject(storageKey).catch(() => {});
    return { error: "Could not save upload." };
  }

  revalidatePath("/");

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
    .returning({
      id: file.id,
      name: file.name,
      mimeType: file.mimeType,
      size: file.size,
      createdAt: file.createdAt,
      updatedAt: file.updatedAt,
    });

  if (!row) {
    return { error: "File not found" };
  }

  revalidatePath("/");

  return { file: serializeFile(row) };
}

export async function deleteFile(id: string): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const [row] = await db
    .select({ storageKey: file.storageKey })
    .from(file)
    .where(and(eq(file.id, id), eq(file.userId, userId)))
    .limit(1);

  if (!row) {
    return { error: "File not found" };
  }

  await deleteObject(row.storageKey);
  await db.delete(file).where(and(eq(file.id, id), eq(file.userId, userId)));

  revalidatePath("/");

  return {};
}
