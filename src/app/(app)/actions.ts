"use server";

import { randomBytes } from "node:crypto";
import {
  and,
  eq,
  gt,
  inArray,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { fileTypeFromBuffer } from "file-type";
import { isBinaryFile } from "isbinaryfile";
import { revalidatePath } from "next/cache";
import pMap from "p-map";

import { db } from "@/db";
import { file, folder, uploadReservation, user } from "@/db/schema";
import { requireUser } from "@/lib/auth/session";
import {
  serializeFolder,
  UUID_PATTERN,
  type FolderRecord,
} from "@/lib/files/folder";
import { fileRecordColumns, getFileById } from "@/lib/queries/file";
import { folderNameSchema } from "./_components/folder-schema";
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
import { getUserUploadConcurrency } from "@/lib/settings/user-settings";
import { hashSharePassword } from "@/lib/files/share-access";
import {
  createReadUrl,
  createUploadUrl,
  deleteObjects,
  ensureBucket,
  objectSize,
  readObjectHead,
  UPLOAD_URL_TTL_SECONDS,
} from "@/lib/files/storage";

const FILE_ID = UUID_PATTERN;
const SNIFF_BYTES = 4100;
const STORAGE_CAPACITY_LOCK_ID = 786274911;
const UPLOAD_RESERVATION_TTL_MS = (UPLOAD_URL_TTL_SECONDS + 5 * 60) * 1000;

type BulkFileResult = { error?: string; ids?: string[] };

function normalizeFileIds(ids: string[]) {
  if (!Array.isArray(ids)) {
    return [];
  }

  return Array.from(
    new Set(ids.filter((id) => typeof id === "string" && FILE_ID.test(id))),
  );
}

function parseFolderName(rawName: unknown) {
  const parsed = folderNameSchema.shape.name.safeParse(rawName);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Invalid folder name.",
    };
  }

  return { name: parsed.data };
}

async function getActiveFolder(id: string, userId: string) {
  if (!UUID_PATTERN.test(id)) {
    return null;
  }

  const [row] = await db
    .select({ id: folder.id, name: folder.name, parentId: folder.parentId })
    .from(folder)
    .where(
      and(
        eq(folder.id, id),
        eq(folder.userId, userId),
        isNull(folder.deletedAt),
      ),
    )
    .limit(1);

  return row ?? null;
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

// All folders below and including a root, including already-trashed ones, so
// trashing an ancestor can absorb previously trashed descendants into its unit.
async function folderSubtreeIds(
  tx: Transaction,
  userId: string,
  rootId: string,
) {
  const result = await tx.execute(sql`
    with recursive subtree as (
      select id from folder
      where id = ${rootId} and user_id = ${userId}
      union
      select child.id from folder child
      join subtree parent on child.parent_id = parent.id
      where child.user_id = ${userId}
    )
    select id from subtree
  `);

  return (result.rows as { id: string }[]).map((row) => row.id);
}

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

function revalidateFilePages(ids?: string | string[]) {
  revalidatePath("/");
  revalidatePath("/shared");
  revalidatePath("/starred");
  revalidatePath("/recent");
  revalidatePath("/trash");
  revalidatePath("/dashboard");

  const previewIds =
    typeof ids === "string" ? [ids] : Array.isArray(ids) ? ids : [];

  for (const id of previewIds) {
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

// Releases reservations after failed uploads so retries are not blocked by them.
async function deleteReservations(userId: string, ids: string[]) {
  if (!ids.length) {
    return;
  }

  await db
    .delete(uploadReservation)
    .where(
      and(
        eq(uploadReservation.userId, userId),
        inArray(uploadReservation.id, ids),
      ),
    )
    .catch(() => {});
}

// Keep an object when a concurrent completeUploads already saved the file row.
async function cleanupFailedUploads(
  userId: string,
  uploads: { id: string; storageKey: string }[],
) {
  const unique = Array.from(
    new Map(uploads.map((upload) => [upload.id, upload])).values(),
  );

  if (!unique.length) {
    return;
  }

  const saved = await db
    .select({ id: file.id })
    .from(file)
    .where(
      and(
        eq(file.userId, userId),
        inArray(
          file.id,
          unique.map((upload) => upload.id),
        ),
      ),
    );
  const savedIds = new Set(saved.map((row) => row.id));
  const keys = unique
    .filter((upload) => !savedIds.has(upload.id))
    .map((upload) => upload.storageKey);

  if (keys.length) {
    await deleteObjects(keys).catch(() => {});
  }

  await deleteReservations(
    userId,
    unique.map((upload) => upload.id),
  );
}

type UploadCreateResult = {
  error?: string;
  id?: string;
  name?: string;
  url?: string;
  fields?: Record<string, string>;
};

// Step 1 of uploads: lock the quota budget once, reserve all declared sizes
// that fit, then hand the browser presigned POSTs whose policy cannot exceed
// each size. Results follow the input order.
export async function createUploads(
  inputs: { name: string; size: number }[],
  folderId: string | null = null,
): Promise<{ error?: string; results: UploadCreateResult[] }> {
  const userId = await currentUserId();
  const list = Array.isArray(inputs) ? inputs : [];

  if (!userId) {
    return {
      error: "Unauthorized",
      results: list.map(() => ({ error: "Unauthorized" })),
    };
  }

  if (!list.length) {
    return { results: [] };
  }

  if (folderId !== null) {
    if (typeof folderId !== "string" || !UUID_PATTERN.test(folderId)) {
      return {
        error: "Folder not found",
        results: list.map(() => ({ error: "Folder not found" })),
      };
    }

    const targetFolder = await getActiveFolder(folderId, userId);

    if (!targetFolder) {
      return {
        error: "Folder not found",
        results: list.map(() => ({ error: "Folder not found" })),
      };
    }
  }

  const results: UploadCreateResult[] = list.map(() => ({}));
  const { maxUploadSizeBytes, storageCapacityBytes } =
    await getStoredAppSettings();

  type Candidate = {
    index: number;
    id: string;
    name: string;
    storageKey: string;
    size: number;
  };
  const candidates: Candidate[] = [];

  list.forEach((input, index) => {
    if (
      !input ||
      typeof input.name !== "string" ||
      !Number.isSafeInteger(input.size) ||
      input.size < 1
    ) {
      results[index] = { error: "No file provided" };
      return;
    }

    if (input.size > maxUploadSizeBytes) {
      results[index] = {
        error: `File is larger than ${formatBytes(maxUploadSizeBytes)}`,
      };
      return;
    }

    const id = crypto.randomUUID();
    const name = sanitizeFileName(input.name);

    candidates.push({
      index,
      id,
      name,
      storageKey: storageKeyFor(userId, id, name),
      size: input.size,
    });
  });

  if (!candidates.length) {
    return { results };
  }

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
      return {
        error: "Account not found",
        expiredKeys: [] as string[],
        accepted: [] as Candidate[],
      };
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
    let availableUser = Math.max(0, account.quotaBytes - usedByUser);
    let availableServer = Number.POSITIVE_INFINITY;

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

      availableServer = Math.max(0, storageCapacityBytes - serverUsed);
    }

    const accepted: Candidate[] = [];

    for (const candidate of candidates) {
      if (candidate.size > availableUser) {
        results[candidate.index] = {
          error: `Storage quota exceeded. ${formatBytes(availableUser)} available.`,
        };
        continue;
      }

      if (candidate.size > availableServer) {
        results[candidate.index] = { error: "Server storage is full." };
        continue;
      }

      accepted.push(candidate);
      availableUser -= candidate.size;
      availableServer -= candidate.size;
    }

    if (accepted.length) {
      await tx.insert(uploadReservation).values(
        accepted.map((candidate) => ({
          id: candidate.id,
          userId,
          sizeBytes: candidate.size,
          storageKey: candidate.storageKey,
          expiresAt: new Date(now.getTime() + UPLOAD_RESERVATION_TTL_MS),
        })),
      );
    }

    return { expiredKeys, accepted };
  });

  // Delete expired objects after commit: an expired upload can no longer be
  // completed, so its bytes are untracked and must not linger on disk.
  if (reserved.expiredKeys.length) {
    await deleteObjects(reserved.expiredKeys).catch(() => {});
  }

  revalidatePath("/dashboard");

  if (reserved.error) {
    for (const candidate of candidates) {
      results[candidate.index] = { error: reserved.error };
    }
    return { results };
  }

  const signed = await Promise.all(
    reserved.accepted.map(async (candidate) => {
      try {
        const { url, fields } = await createUploadUrl(
          candidate.storageKey,
          candidate.size,
        );
        return { candidate, url, fields };
      } catch {
        return { candidate, url: undefined, fields: undefined };
      }
    }),
  );
  const failedIds: string[] = [];

  for (const entry of signed) {
    if (entry.url && entry.fields) {
      results[entry.candidate.index] = {
        id: entry.candidate.id,
        name: entry.candidate.name,
        url: entry.url,
        fields: entry.fields,
      };
    } else {
      failedIds.push(entry.candidate.id);
      results[entry.candidate.index] = { error: "Could not start upload." };
    }
  }

  await deleteReservations(userId, failedIds);

  return { results };
}

export async function cancelUploads(
  ids: string[],
): Promise<{ error?: string }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const fileIds = normalizeFileIds(ids);

  if (!fileIds.length) {
    return {};
  }

  await deleteReservations(userId, fileIds);
  revalidatePath("/", "layout");
  return {};
}

// Step 2: the objects exist, so verify them and record metadata in one batch.
// Types come from the bytes, never from the browser: known formats use
// file-type, unknown ones fall back to text/plain or application/octet-stream.
// Results follow the input order.
export async function completeUploads(
  inputs: { id: string; name: string }[],
  folderId: string | null = null,
): Promise<{ error?: string; results: { id: string; error?: string }[] }> {
  const userId = await currentUserId();
  const list = Array.isArray(inputs) ? inputs : [];
  const results: { id: string; error?: string }[] = list.map((input) => ({
    id: input?.id ?? "",
  }));

  if (!userId) {
    return {
      error: "Unauthorized",
      results: results.map((result) => ({
        ...result,
        error: "Unauthorized",
      })),
    };
  }

  if (!list.length) {
    return { results };
  }

  const firstIndexOf = new Map<string, number>();
  const duplicateOf = new Map<number, number>();
  const unique: { id: string; name: string; index: number }[] = [];

  list.forEach((input, index) => {
    const id = typeof input?.id === "string" ? input.id : "";

    if (!FILE_ID.test(id)) {
      results[index].error = "Upload not found";
      return;
    }

    const firstIndex = firstIndexOf.get(id);

    if (firstIndex !== undefined) {
      duplicateOf.set(index, firstIndex);
      return;
    }

    firstIndexOf.set(id, index);
    unique.push({
      id,
      name: typeof input?.name === "string" ? input.name : "",
      index,
    });
  });

  const existingRows = unique.length
    ? await db
        .select({ id: file.id })
        .from(file)
        .where(
          and(
            eq(file.userId, userId),
            inArray(
              file.id,
              unique.map((entry) => entry.id),
            ),
          ),
        )
    : [];
  const existingIds = new Set(existingRows.map((row) => row.id));
  const pending = unique.filter((entry) => !existingIds.has(entry.id));

  if (folderId !== null) {
    if (typeof folderId !== "string" || !UUID_PATTERN.test(folderId)) {
      for (const entry of unique) {
        results[entry.index].error = "Folder not found";
      }
      for (const [duplicateIndex, firstIndex] of duplicateOf) {
        results[duplicateIndex] = { ...results[firstIndex] };
      }
      await cleanupFailedUploads(
        userId,
        pending.map((entry) => ({
          id: entry.id,
          storageKey: storageKeyFor(
            userId,
            entry.id,
            sanitizeFileName(entry.name),
          ),
        })),
      );
      return { error: "Folder not found", results };
    }

    const targetFolder = await getActiveFolder(folderId, userId);

    if (!targetFolder) {
      for (const entry of unique) {
        results[entry.index].error = "Folder not found";
      }
      for (const [duplicateIndex, firstIndex] of duplicateOf) {
        results[duplicateIndex] = { ...results[firstIndex] };
      }
      await cleanupFailedUploads(
        userId,
        pending.map((entry) => ({
          id: entry.id,
          storageKey: storageKeyFor(
            userId,
            entry.id,
            sanitizeFileName(entry.name),
          ),
        })),
      );
      return { error: "Folder not found", results };
    }
  }

  const targetFolderId = folderId;

  const [{ maxUploadSizeBytes }, uploadConcurrency] = await Promise.all([
    getStoredAppSettings(),
    getUserUploadConcurrency(userId),
  ]);

  type ReadyUpload = {
    id: string;
    index: number;
    name: string;
    storageKey: string;
    size: number;
    mimeType: string;
  };
  const ready: ReadyUpload[] = [];
  const reservationOnlyIds: string[] = [];
  const cleanupItems: { id: string; storageKey: string }[] = [];

  await pMap(
    pending,
    async (entry) => {
      const name = sanitizeFileName(entry.name);
      const storageKey = storageKeyFor(userId, entry.id, name);
      const size = await objectSize(storageKey);

      if (size === null || size < 1) {
        results[entry.index].error = "Upload not found";
        reservationOnlyIds.push(entry.id);
        return;
      }

      if (size > maxUploadSizeBytes) {
        results[entry.index].error =
          `File is larger than ${formatBytes(maxUploadSizeBytes)}`;
        cleanupItems.push({ id: entry.id, storageKey });
        return;
      }

      const head = await readObjectHead(storageKey, SNIFF_BYTES).catch(
        () => null,
      );
      const detected = head && (await fileTypeFromBuffer(head));
      const mimeType = detected
        ? safeMimeType(detected.mime)
        : head && !(await isBinaryFile(Buffer.from(head)))
          ? "text/plain"
          : "application/octet-stream";

      ready.push({
        id: entry.id,
        index: entry.index,
        name,
        storageKey,
        size,
        mimeType,
      });
    },
    { concurrency: uploadConcurrency },
  );

  let savedCount = 0;

  if (ready.length) {
    try {
      const outcome = await db.transaction(async (tx) => {
        const now = new Date();
        const reservations = await tx
          .select({
            id: uploadReservation.id,
            sizeBytes: uploadReservation.sizeBytes,
            expiresAt: uploadReservation.expiresAt,
          })
          .from(uploadReservation)
          .where(
            and(
              eq(uploadReservation.userId, userId),
              inArray(
                uploadReservation.id,
                ready.map((upload) => upload.id),
              ),
            ),
          )
          .for("update");
        const reservationById = new Map(
          reservations.map((reservation) => [reservation.id, reservation]),
        );
        const accepted: ReadyUpload[] = [];
        const failed: { upload: ReadyUpload; error: string }[] = [];

        for (const upload of ready) {
          const reservation = reservationById.get(upload.id);

          if (!reservation || reservation.expiresAt <= now) {
            failed.push({ upload, error: "Upload expired. Try again." });
            continue;
          }

          if (upload.size > reservation.sizeBytes) {
            failed.push({ upload, error: "File changed during upload." });
            continue;
          }

          accepted.push(upload);
        }

        if (accepted.length && targetFolderId) {
          const [activeFolder] = await tx
            .select({ id: folder.id })
            .from(folder)
            .where(
              and(
                eq(folder.id, targetFolderId),
                eq(folder.userId, userId),
                isNull(folder.deletedAt),
              ),
            )
            .limit(1);

          if (!activeFolder) {
            for (const upload of accepted) {
              failed.push({ upload, error: "Folder not found" });
            }
            accepted.length = 0;
          }
        }

        const inserted = accepted.length
          ? await tx
              .insert(file)
              .values(
                accepted.map((upload) => ({
                  id: upload.id,
                  userId,
                  folderId: targetFolderId,
                  name: upload.name,
                  mimeType: upload.mimeType,
                  size: upload.size,
                  storageKey: upload.storageKey,
                  lastViewedAt: now,
                })),
              )
              .onConflictDoNothing()
              .returning({ id: file.id })
          : [];
        const insertedIds = new Set(inserted.map((row) => row.id));
        const insertedUploads = accepted.filter((upload) =>
          insertedIds.has(upload.id),
        );
        const conflicted = accepted.filter(
          (upload) => !insertedIds.has(upload.id),
        );

        if (insertedUploads.length) {
          await tx.delete(uploadReservation).where(
            and(
              eq(uploadReservation.userId, userId),
              inArray(
                uploadReservation.id,
                insertedUploads.map((upload) => upload.id),
              ),
            ),
          );
        }

        return { failed, conflicted, inserted: insertedUploads };
      });

      for (const item of outcome.failed) {
        results[item.upload.index].error = item.error;
        cleanupItems.push({
          id: item.upload.id,
          storageKey: item.upload.storageKey,
        });
      }

      for (const upload of outcome.conflicted) {
        results[upload.index].error = "Could not save upload.";
        cleanupItems.push({ id: upload.id, storageKey: upload.storageKey });
      }

      savedCount = outcome.inserted.length;
    } catch {
      // The bytes are already in storage; remove them so a failed upload does
      // not leave an object nobody can see or delete.
      for (const upload of ready) {
        results[upload.index].error = "Could not save upload.";
        cleanupItems.push({ id: upload.id, storageKey: upload.storageKey });
      }
    }
  }

  await deleteReservations(userId, reservationOnlyIds);
  await cleanupFailedUploads(userId, cleanupItems);

  if (savedCount > 0) {
    revalidatePath("/");
    revalidatePath("/recent");
    revalidatePath("/", "layout");
  }

  for (const [duplicateIndex, firstIndex] of duplicateOf) {
    results[duplicateIndex] = { ...results[firstIndex] };
  }

  return { results };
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

export async function createFolder(
  parentId: string | null,
  rawName: string,
): Promise<{ error?: string; folder?: FolderRecord }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const parsed = parseFolderName(rawName);

  if ("error" in parsed) {
    return { error: parsed.error };
  }

  let parent: string | null = null;

  if (parentId !== null) {
    if (typeof parentId !== "string") {
      return { error: "Folder not found" };
    }

    const parentFolder = await getActiveFolder(parentId, userId);

    if (!parentFolder) {
      return { error: "Folder not found" };
    }

    parent = parentFolder.id;
  }

  const [row] = await db
    .insert(folder)
    .values({
      id: crypto.randomUUID(),
      userId,
      parentId: parent,
      name: parsed.name,
    })
    .returning({
      id: folder.id,
      name: folder.name,
      parentId: folder.parentId,
      deletedAt: folder.deletedAt,
      createdAt: folder.createdAt,
      updatedAt: folder.updatedAt,
    });

  revalidatePath("/");

  return { folder: serializeFolder(row) };
}

const MAX_UPLOAD_FOLDER_PATHS = 2000;
const MAX_UPLOAD_FOLDER_DEPTH = 64;

// Creates the directory hierarchy for folder uploads under the destination,
// reusing existing folders with the same name instead of duplicating them.
export async function ensureUploadFolders(
  destinationId: string | null,
  paths: string[][],
): Promise<{ error?: string; folderIds?: string[] }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const list = Array.isArray(paths) ? paths : [];

  if (!list.length) {
    return { folderIds: [] };
  }

  if (list.length > MAX_UPLOAD_FOLDER_PATHS) {
    return { error: "Too many folders to create." };
  }

  let destination: string | null = null;

  if (destinationId !== null) {
    if (
      typeof destinationId !== "string" ||
      !UUID_PATTERN.test(destinationId)
    ) {
      return { error: "Folder not found" };
    }

    const target = await getActiveFolder(destinationId, userId);

    if (!target) {
      return { error: "Folder not found" };
    }

    destination = target.id;
  }

  const normalizedPaths: string[][] = [];

  for (const rawPath of list) {
    if (
      !Array.isArray(rawPath) ||
      rawPath.length === 0 ||
      rawPath.length > MAX_UPLOAD_FOLDER_DEPTH
    ) {
      return { error: "Invalid folder path." };
    }

    const segments: string[] = [];

    for (const rawSegment of rawPath) {
      const parsed = parseFolderName(rawSegment);

      if ("error" in parsed) {
        return { error: parsed.error };
      }

      segments.push(parsed.name);
    }

    normalizedPaths.push(segments);
  }

  const ensured = await db.transaction(async (tx) => {
    const activeFolders = await tx
      .select({ id: folder.id, name: folder.name, parentId: folder.parentId })
      .from(folder)
      .where(and(eq(folder.userId, userId), isNull(folder.deletedAt)));
    const existing = new Map<string, string>();
    const keyFor = (parentId: string | null, name: string) =>
      `${parentId ?? ""}\u0000${name.toLowerCase()}`;
    let created = false;

    for (const row of activeFolders) {
      const key = keyFor(row.parentId, row.name);

      if (!existing.has(key)) {
        existing.set(key, row.id);
      }
    }

    const memo = new Map<string, string>();
    const folderIds: string[] = [];

    for (const segments of normalizedPaths) {
      const memoKey = segments
        .map((segment) => segment.toLowerCase())
        .join("\u0000");
      const cached = memo.get(memoKey);

      if (cached) {
        folderIds.push(cached);
        continue;
      }

      let parentId = destination;

      for (const segment of segments) {
        const key = keyFor(parentId, segment);
        const existingId = existing.get(key);

        if (existingId) {
          parentId = existingId;
          continue;
        }

        const id = crypto.randomUUID();

        await tx.insert(folder).values({
          id,
          userId,
          parentId,
          name: segment,
        });
        existing.set(key, id);
        parentId = id;
        created = true;
      }

      const resolvedId = parentId as string;

      memo.set(memoKey, resolvedId);
      folderIds.push(resolvedId);
    }

    return { folderIds, created };
  });

  if (ensured.created) {
    revalidatePath("/");
  }

  return { folderIds: ensured.folderIds };
}

export async function renameFolder(
  id: string,
  rawName: string,
): Promise<{ error?: string; folder?: FolderRecord }> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  if (!UUID_PATTERN.test(id)) {
    return { error: "Folder not found" };
  }

  const parsed = parseFolderName(rawName);

  if ("error" in parsed) {
    return { error: parsed.error };
  }

  const [row] = await db
    .update(folder)
    .set({ name: parsed.name })
    .where(
      and(
        eq(folder.id, id),
        eq(folder.userId, userId),
        isNull(folder.deletedAt),
      ),
    )
    .returning({
      id: folder.id,
      name: folder.name,
      parentId: folder.parentId,
      deletedAt: folder.deletedAt,
      createdAt: folder.createdAt,
      updatedAt: folder.updatedAt,
    });

  if (!row) {
    return { error: "Folder not found" };
  }

  revalidatePath("/");

  return { folder: serializeFolder(row) };
}

export async function moveItems(input: {
  fileIds: string[];
  folderIds: string[];
  targetFolderId: string | null;
}): Promise<{
  error?: string;
  movedFileIds?: string[];
  movedFolderIds?: string[];
}> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const fileIds = normalizeFileIds(input?.fileIds ?? []);
  const folderIds = normalizeFileIds(input?.folderIds ?? []);

  if (!fileIds.length && !folderIds.length) {
    return { movedFileIds: [], movedFolderIds: [] };
  }

  const rawTarget = input?.targetFolderId ?? null;

  if (rawTarget !== null && typeof rawTarget !== "string") {
    return { error: "Folder not found" };
  }

  type MoveResult =
    { error: string } | { movedFileIds: string[]; movedFolderIds: string[] };

  const moved = await db.transaction(async (tx): Promise<MoveResult> => {
    // Serializes folder moves per user so concurrent moves cannot form a cycle.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext('folder-move'), hashtext(${userId}))`,
    );

    let targetFolderId: string | null = null;

    if (rawTarget !== null) {
      if (!UUID_PATTERN.test(rawTarget)) {
        return { error: "Folder not found" };
      }

      const [target] = await tx
        .select({ id: folder.id })
        .from(folder)
        .where(
          and(
            eq(folder.id, rawTarget),
            eq(folder.userId, userId),
            isNull(folder.deletedAt),
          ),
        )
        .limit(1);

      if (!target) {
        return { error: "Folder not found" };
      }

      targetFolderId = target.id;
    }

    const activeFolders = await tx
      .select({ id: folder.id, parentId: folder.parentId })
      .from(folder)
      .where(and(eq(folder.userId, userId), isNull(folder.deletedAt)));
    const parentById = new Map(
      activeFolders.map((row) => [row.id, row.parentId]),
    );
    const selectedFolders = new Set(folderIds);

    // A folder and one of its descendants cannot move together; the descendant
    // would otherwise be detached from its parent.
    for (const folderId of folderIds) {
      const seen = new Set<string>();
      let parentId = parentById.get(folderId) ?? null;

      while (parentId && !seen.has(parentId)) {
        if (selectedFolders.has(parentId)) {
          return {
            error: "Cannot move a folder and its subfolder together.",
          };
        }

        seen.add(parentId);
        parentId = parentById.get(parentId) ?? null;
      }
    }

    if (targetFolderId) {
      const seen = new Set<string>();
      let cursor: string | null = targetFolderId;

      while (cursor && !seen.has(cursor)) {
        if (selectedFolders.has(cursor)) {
          return {
            error: "Cannot move a folder into itself or its subfolder.",
          };
        }

        seen.add(cursor);
        cursor = parentById.get(cursor) ?? null;
      }
    }

    const activeFileTargets = fileIds.length
      ? await tx
          .select({ id: file.id, folderId: file.folderId })
          .from(file)
          .where(
            and(
              eq(file.userId, userId),
              inArray(file.id, fileIds),
              isNull(file.deletedAt),
            ),
          )
      : [];
    const activeFolderIds = folderIds.filter((id) => parentById.has(id));
    const filesToMove = activeFileTargets
      .filter((row) => row.folderId !== targetFolderId)
      .map((row) => row.id);
    const foldersToMove = activeFolderIds.filter(
      (id) => parentById.get(id) !== targetFolderId,
    );
    const existingCount = activeFileTargets.length + activeFolderIds.length;

    if (
      existingCount > 0 &&
      filesToMove.length === 0 &&
      foldersToMove.length === 0
    ) {
      return {
        error:
          existingCount === 1
            ? "Item is already in this folder."
            : "Items are already in this folder.",
      };
    }

    const movedFiles = filesToMove.length
      ? await tx
          .update(file)
          .set({ folderId: targetFolderId })
          .where(
            and(
              eq(file.userId, userId),
              inArray(file.id, filesToMove),
              isNull(file.deletedAt),
            ),
          )
          .returning({ id: file.id })
      : [];
    const movedFolders = foldersToMove.length
      ? await tx
          .update(folder)
          .set({ parentId: targetFolderId })
          .where(
            and(
              eq(folder.userId, userId),
              inArray(folder.id, foldersToMove),
              isNull(folder.deletedAt),
            ),
          )
          .returning({ id: folder.id })
      : [];

    return {
      movedFileIds: movedFiles.map((row) => row.id),
      movedFolderIds: movedFolders.map((row) => row.id),
    };
  });

  if ("error" in moved) {
    return { error: moved.error };
  }

  if (moved.movedFileIds.length || moved.movedFolderIds.length) {
    revalidatePath("/");
  }

  return moved;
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

export async function setStarredMany(
  ids: string[],
  starred: boolean,
): Promise<BulkFileResult> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const fileIds = normalizeFileIds(ids);

  if (!fileIds.length) {
    return { ids: [] };
  }

  const rows = await db
    .update(file)
    .set({ starredAt: starred ? new Date() : null })
    .where(and(eq(file.userId, userId), inArray(file.id, fileIds)))
    .returning({ id: file.id });
  const updatedIds = rows.map((row) => row.id);

  if (!updatedIds.length) {
    return { ids: [] };
  }

  revalidatePath("/");
  revalidatePath("/starred");

  for (const id of updatedIds) {
    revalidatePath(`/files/${id}/preview`);
  }

  return { ids: updatedIds };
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

export async function revokeShares(ids: string[]): Promise<BulkFileResult> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const fileIds = normalizeFileIds(ids);

  if (!fileIds.length) {
    return { ids: [] };
  }

  const rows = await db
    .update(file)
    .set({ shareToken: null, shareExpiresAt: null, sharePasswordHash: null })
    .where(and(eq(file.userId, userId), inArray(file.id, fileIds)))
    .returning({ id: file.id });
  const revokedIds = rows.map((row) => row.id);

  if (!revokedIds.length) {
    return { ids: [] };
  }

  revalidatePath("/");
  revalidatePath("/shared");

  for (const id of revokedIds) {
    revalidatePath(`/files/${id}/preview`);
  }

  return { ids: revokedIds };
}

// Soft delete: the rows and their bytes stay, but every active view hides them.
// Share tokens are revoked so trashed files cannot be opened by old links.
export async function trashFiles(ids: string[]): Promise<BulkFileResult> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const fileIds = normalizeFileIds(ids);

  if (!fileIds.length) {
    return { ids: [] };
  }

  const rows = await db
    .update(file)
    .set({
      deletedAt: new Date(),
      shareToken: null,
      shareExpiresAt: null,
      sharePasswordHash: null,
    })
    .where(
      and(
        eq(file.userId, userId),
        inArray(file.id, fileIds),
        isNull(file.deletedAt),
      ),
    )
    .returning({ id: file.id });
  const trashedIds = rows.map((row) => row.id);

  if (trashedIds.length) {
    revalidateFilePages(trashedIds);
  }

  return { ids: trashedIds };
}

export async function trashFolders(ids: string[]): Promise<BulkFileResult> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const folderIds = normalizeFileIds(ids);

  if (!folderIds.length) {
    return { ids: [] };
  }

  const result = await db.transaction(async (tx) => {
    const now = new Date();
    const selected = await tx
      .select({ id: folder.id })
      .from(folder)
      .where(
        and(
          eq(folder.userId, userId),
          inArray(folder.id, folderIds),
          isNull(folder.deletedAt),
        ),
      );
    const activeFolders = await tx
      .select({ id: folder.id, parentId: folder.parentId })
      .from(folder)
      .where(and(eq(folder.userId, userId), isNull(folder.deletedAt)));
    const parentById = new Map(
      activeFolders.map((row) => [row.id, row.parentId]),
    );
    const selectedIds = new Set(selected.map((row) => row.id));
    // If a folder and its ancestor are both selected, only the outer root is
    // processed so the whole subtree shares one trash root.
    const roots = selected.filter((row) => {
      const seen = new Set<string>();
      let parentId = parentById.get(row.id) ?? null;

      while (parentId && !seen.has(parentId)) {
        if (selectedIds.has(parentId)) {
          return false;
        }

        seen.add(parentId);
        parentId = parentById.get(parentId) ?? null;
      }

      return true;
    });
    const trashedFolderIds: string[] = [];
    const trashedFileIds: string[] = [];

    for (const root of roots) {
      const subtreeFolderIds = await folderSubtreeIds(tx, userId, root.id);

      if (!subtreeFolderIds.length) {
        continue;
      }

      const files = await tx
        .select({ id: file.id, deletedAt: file.deletedAt })
        .from(file)
        .where(
          and(
            eq(file.userId, userId),
            inArray(file.folderId, subtreeFolderIds),
          ),
        );
      const activeFileIds = files
        .filter((row) => row.deletedAt === null)
        .map((row) => row.id);
      const trashedFileIdsInSubtree = files
        .filter((row) => row.deletedAt !== null)
        .map((row) => row.id);

      await tx
        .update(folder)
        .set({ deletedAt: now, trashRootId: root.id })
        .where(
          and(
            eq(folder.userId, userId),
            inArray(folder.id, subtreeFolderIds),
            isNull(folder.deletedAt),
          ),
        );
      // Previously trashed descendants join this folder's trash unit, so
      // restoring or deleting the folder handles them as one item.
      await tx
        .update(folder)
        .set({ trashRootId: root.id })
        .where(
          and(
            eq(folder.userId, userId),
            inArray(folder.id, subtreeFolderIds),
            isNotNull(folder.deletedAt),
          ),
        );

      if (activeFileIds.length) {
        await tx
          .update(file)
          .set({
            deletedAt: now,
            trashRootId: root.id,
            shareToken: null,
            shareExpiresAt: null,
            sharePasswordHash: null,
          })
          .where(
            and(
              eq(file.userId, userId),
              inArray(file.id, activeFileIds),
              isNull(file.deletedAt),
            ),
          );
      }

      if (trashedFileIdsInSubtree.length) {
        await tx
          .update(file)
          .set({
            trashRootId: root.id,
            shareToken: null,
            shareExpiresAt: null,
            sharePasswordHash: null,
          })
          .where(
            and(
              eq(file.userId, userId),
              inArray(file.id, trashedFileIdsInSubtree),
              isNotNull(file.deletedAt),
            ),
          );
      }

      if (files.length) {
        trashedFileIds.push(...files.map((row) => row.id));
      }

      trashedFolderIds.push(root.id);
    }

    return { folderIds: trashedFolderIds, fileIds: trashedFileIds };
  });

  if (result.folderIds.length) {
    revalidateFilePages(result.fileIds);
  }

  return { ids: result.folderIds };
}

export async function restoreFolders(ids: string[]): Promise<BulkFileResult> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const folderIds = normalizeFileIds(ids);

  if (!folderIds.length) {
    return { ids: [] };
  }

  const restoredIds = await db.transaction(async (tx) => {
    const roots = await tx
      .select({
        id: folder.id,
        parentId: folder.parentId,
      })
      .from(folder)
      .where(
        and(
          eq(folder.userId, userId),
          inArray(folder.id, folderIds),
          isNotNull(folder.deletedAt),
          or(eq(folder.trashRootId, folder.id), isNull(folder.trashRootId)),
        ),
      );
    const restored: string[] = [];

    for (const root of roots) {
      let parentId = root.parentId;

      if (parentId) {
        const [parent] = await tx
          .select({ id: folder.id })
          .from(folder)
          .where(
            and(
              eq(folder.id, parentId),
              eq(folder.userId, userId),
              isNull(folder.deletedAt),
            ),
          )
          .limit(1);

        if (!parent) {
          parentId = null;
        }
      }

      const updated = await tx
        .update(folder)
        .set({ deletedAt: null, trashRootId: null, parentId })
        .where(
          and(
            eq(folder.userId, userId),
            eq(folder.id, root.id),
            isNotNull(folder.deletedAt),
          ),
        )
        .returning({ id: folder.id });

      if (!updated.length) {
        continue;
      }

      await tx
        .update(folder)
        .set({ deletedAt: null, trashRootId: null })
        .where(
          and(
            eq(folder.userId, userId),
            eq(folder.trashRootId, root.id),
            ne(folder.id, root.id),
            isNotNull(folder.deletedAt),
          ),
        );
      await tx
        .update(file)
        .set({ deletedAt: null, trashRootId: null })
        .where(
          and(
            eq(file.userId, userId),
            eq(file.trashRootId, root.id),
            isNotNull(file.deletedAt),
          ),
        );

      restored.push(root.id);
    }

    return restored;
  });

  if (restoredIds.length) {
    revalidateFilePages();
  }

  return { ids: restoredIds };
}

export async function deleteFoldersForever(
  ids: string[],
): Promise<BulkFileResult> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const folderIds = normalizeFileIds(ids);

  if (!folderIds.length) {
    return { ids: [] };
  }

  const roots = await db
    .select({ id: folder.id })
    .from(folder)
    .where(
      and(
        eq(folder.userId, userId),
        inArray(folder.id, folderIds),
        isNotNull(folder.deletedAt),
        or(eq(folder.trashRootId, folder.id), isNull(folder.trashRootId)),
      ),
    );

  if (!roots.length) {
    return { ids: [] };
  }

  const rootIds = roots.map((row) => row.id);
  const allFolders = await db
    .select({ id: folder.id, parentId: folder.parentId })
    .from(folder)
    .where(eq(folder.userId, userId));
  const childrenByParent = new Map<string, string[]>();

  for (const row of allFolders) {
    if (!row.parentId) continue;
    const children = childrenByParent.get(row.parentId) ?? [];
    children.push(row.id);
    childrenByParent.set(row.parentId, children);
  }

  const subtree = new Set<string>();
  const queue = [...rootIds];

  while (queue.length) {
    const id = queue.pop();

    if (!id || subtree.has(id)) continue;

    subtree.add(id);
    queue.push(...(childrenByParent.get(id) ?? []));
  }

  const subtreeIds = Array.from(subtree);
  const files = await db
    .select({ id: file.id, storageKey: file.storageKey })
    .from(file)
    .where(and(eq(file.userId, userId), inArray(file.folderId, subtreeIds)));

  if (files.length) {
    await deleteObjects(files.map((row) => row.storageKey));
    await db.delete(file).where(
      and(
        eq(file.userId, userId),
        inArray(
          file.id,
          files.map((row) => row.id),
        ),
      ),
    );
  }

  // Folder rows cascade to descendants through parentId.
  await db
    .delete(folder)
    .where(and(eq(folder.userId, userId), inArray(folder.id, rootIds)));

  revalidateFilePages();
  revalidatePath("/", "layout");

  return { ids: rootIds };
}

export async function restoreFiles(ids: string[]): Promise<BulkFileResult> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const fileIds = normalizeFileIds(ids);

  if (!fileIds.length) {
    return { ids: [] };
  }

  const restoredIds = await db.transaction(async (tx) => {
    const targets = await tx
      .select({ id: file.id, folderId: file.folderId })
      .from(file)
      .where(
        and(
          eq(file.userId, userId),
          inArray(file.id, fileIds),
          isNotNull(file.deletedAt),
        ),
      );

    if (!targets.length) {
      return [];
    }

    const folderIds = Array.from(
      new Set(
        targets
          .map((target) => target.folderId)
          .filter((id): id is string => id !== null),
      ),
    );
    const activeFolders = folderIds.length
      ? await tx
          .select({ id: folder.id })
          .from(folder)
          .where(
            and(
              eq(folder.userId, userId),
              inArray(folder.id, folderIds),
              isNull(folder.deletedAt),
            ),
          )
      : [];
    const activeFolderIds = new Set(activeFolders.map((row) => row.id));
    const keepIds = targets
      .filter(
        (target) =>
          target.folderId !== null && activeFolderIds.has(target.folderId),
      )
      .map((target) => target.id);
    const detachIds = targets
      .filter(
        (target) =>
          target.folderId === null || !activeFolderIds.has(target.folderId),
      )
      .map((target) => target.id);
    const restored: string[] = [];

    if (keepIds.length) {
      const rows = await tx
        .update(file)
        .set({ deletedAt: null, trashRootId: null })
        .where(
          and(
            eq(file.userId, userId),
            inArray(file.id, keepIds),
            isNotNull(file.deletedAt),
          ),
        )
        .returning({ id: file.id });
      restored.push(...rows.map((row) => row.id));
    }

    if (detachIds.length) {
      const rows = await tx
        .update(file)
        .set({ deletedAt: null, trashRootId: null, folderId: null })
        .where(
          and(
            eq(file.userId, userId),
            inArray(file.id, detachIds),
            isNotNull(file.deletedAt),
          ),
        )
        .returning({ id: file.id });
      restored.push(...rows.map((row) => row.id));
    }

    return restored;
  });

  if (restoredIds.length) {
    revalidateFilePages(restoredIds);
  }

  return { ids: restoredIds };
}

// Only rows already in the trash can be purged, so ids alone cannot skip it.
export async function deleteFilesForever(
  ids: string[],
): Promise<BulkFileResult> {
  const userId = await currentUserId();

  if (!userId) {
    return { error: "Unauthorized" };
  }

  const fileIds = normalizeFileIds(ids);

  if (!fileIds.length) {
    return { ids: [] };
  }

  const rows = await db
    .select({ id: file.id, storageKey: file.storageKey })
    .from(file)
    .where(
      and(
        eq(file.userId, userId),
        inArray(file.id, fileIds),
        isNotNull(file.deletedAt),
      ),
    );

  if (!rows.length) {
    return { ids: [] };
  }

  const rowIds = rows.map((row) => row.id);

  // Object delete is idempotent, so a retry after a failed row delete is safe.
  await deleteObjects(rows.map((row) => row.storageKey));
  await db
    .delete(file)
    .where(and(eq(file.userId, userId), inArray(file.id, rowIds)));

  revalidateFilePages(rowIds);
  revalidatePath("/", "layout");

  return { ids: rowIds };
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
  const trashedFolders = await db
    .select({ id: folder.id })
    .from(folder)
    .where(and(eq(folder.userId, userId), isNotNull(folder.deletedAt)));

  if (!rows.length && !trashedFolders.length) {
    return {};
  }

  if (rows.length) {
    await deleteObjects(rows.map((row) => row.storageKey));
    await db
      .delete(file)
      .where(and(eq(file.userId, userId), isNotNull(file.deletedAt)));
  }

  if (trashedFolders.length) {
    await db
      .delete(folder)
      .where(and(eq(folder.userId, userId), isNotNull(folder.deletedAt)));
  }

  revalidateFilePages();
  revalidatePath("/", "layout");

  return {};
}
