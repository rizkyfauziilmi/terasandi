"use server";

import { APIError } from "better-auth/api";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";

import { auth } from "@/lib/auth/server";
import { requireAdmin, requireUser } from "@/lib/auth/session";
import { BYTES_PER_GB, formatBytes } from "@/lib/files/record";
import {
  createUploadUrl,
  deleteObject,
  ensureBucket,
  objectSize,
  readObject,
  writeObject,
} from "@/lib/files/storage";
import {
  getStoredAppSettings,
  setStoredAppSettings,
} from "@/lib/settings/app-settings";
import {
  getUserUploadConcurrency,
  setUserUploadConcurrency,
} from "@/lib/settings/user-settings";
import {
  AVATAR_MAX_BYTES,
  AVATAR_MIME_TYPES,
  AVATAR_OUTPUT_EXTENSION,
  avatarExtensionForMime,
  avatarImageUrl,
  avatarStorageKey,
  avatarUploadKey,
  parseAvatarExtension,
  parseAvatarUrl,
} from "@/lib/user/avatar";
import { normalizeAvatar } from "@/lib/user/avatar-image";
import { updateAppSettingsSchema } from "./_components/app-settings-schema";
import { profileSchema } from "./_components/profile-schema";
import { updateUploadSettingsSchema } from "./_components/upload-settings-schema";

export async function getAppSettings(): Promise<{
  error?: string;
  settings?: Awaited<ReturnType<typeof getStoredAppSettings>>;
}> {
  if (!(await requireAdmin())) {
    return { error: "Unauthorized" };
  }

  return { settings: await getStoredAppSettings() };
}

export async function updateAppSettings(input: {
  maxUploadSizeGb: number;
  storageCapacityGb: number;
  defaultUserQuotaGb: number;
}): Promise<{ error?: string }> {
  if (!(await requireAdmin())) {
    return { error: "Unauthorized" };
  }

  const parsed = updateAppSettingsSchema.safeParse(input);

  if (!parsed.success) {
    return { error: "Enter valid app settings." };
  }

  await setStoredAppSettings({
    maxUploadSizeBytes: Math.max(
      1,
      Math.floor(parsed.data.maxUploadSizeGb * BYTES_PER_GB),
    ),
    storageCapacityBytes: Math.floor(
      parsed.data.storageCapacityGb * BYTES_PER_GB,
    ),
    defaultUserQuotaBytes: Math.floor(
      parsed.data.defaultUserQuotaGb * BYTES_PER_GB,
    ),
  });

  revalidatePath("/", "layout");
  revalidatePath("/settings");
  revalidatePath("/dashboard");

  return {};
}

export async function getUploadSettings(): Promise<{
  error?: string;
  settings?: { concurrency: number };
}> {
  const currentUser = await requireUser();

  if (!currentUser) {
    return { error: "Unauthorized" };
  }

  return {
    settings: {
      concurrency: await getUserUploadConcurrency(currentUser.id),
    },
  };
}

export async function updateUploadSettings(input: {
  concurrency: number;
}): Promise<{ error?: string }> {
  const currentUser = await requireUser();

  if (!currentUser) {
    return { error: "Unauthorized" };
  }

  const parsed = updateUploadSettingsSchema.safeParse(input);

  if (!parsed.success) {
    return { error: "Choose a valid parallel upload count." };
  }

  await setUserUploadConcurrency(currentUser.id, parsed.data.concurrency);

  revalidatePath("/");
  revalidatePath("/settings");

  return {};
}

export async function updateProfile(input: {
  username: string;
}): Promise<{ error?: string; field?: "username" }> {
  const currentUser = await requireUser();

  if (!currentUser) {
    return { error: "Unauthorized" };
  }

  const parsed = profileSchema.safeParse(input);

  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Enter a valid username.",
      field: "username",
    };
  }

  // Profile only edits the username. The display name follows the email local
  // part, and email itself is not editable here. Better Auth's username plugin
  // keeps displayUsername separate from the normalized username, so send both
  // or the old display name stays in the session.
  const name = currentUser.email.split("@")[0] || currentUser.name;
  const username = parsed.data.username;

  try {
    await auth.api.updateUser({
      body: {
        name,
        username,
        displayUsername: username,
      },
      headers: await headers(),
    });
  } catch (error) {
    if (error instanceof APIError) {
      const message = error.message || "Could not update profile.";

      return {
        error: message,
        field: /username/i.test(message) ? "username" : undefined,
      };
    }

    return { error: "Could not update profile." };
  }

  revalidatePath("/settings");
  revalidatePath("/", "layout");

  return {};
}

export async function createAvatarUpload(input: {
  type: string;
  size: number;
}): Promise<{
  error?: string;
  url?: string;
  fields?: Record<string, string>;
  ext?: string;
}> {
  const currentUser = await requireUser();

  if (!currentUser) {
    return { error: "Unauthorized" };
  }

  if (!Number.isSafeInteger(input.size) || input.size < 1) {
    return { error: "Choose an image to upload." };
  }

  if (input.size > AVATAR_MAX_BYTES) {
    return { error: `Image is larger than ${formatBytes(AVATAR_MAX_BYTES)}.` };
  }

  const ext = avatarExtensionForMime(input.type);

  if (!ext) {
    return { error: "Use a PNG, JPG, WebP or GIF image." };
  }

  try {
    await ensureBucket();

    const { url, fields } = await createUploadUrl(
      avatarUploadKey(currentUser.id, ext),
      AVATAR_MAX_BYTES,
    );

    return { url, fields, ext };
  } catch {
    return { error: "Could not start upload." };
  }
}

export async function completeAvatarUpload(input: {
  ext: string;
}): Promise<{ error?: string; image?: string }> {
  const currentUser = await requireUser();

  if (!currentUser) {
    return { error: "Unauthorized" };
  }

  const ext = parseAvatarExtension(input.ext);

  if (!ext) {
    return { error: "Use a PNG, JPG, WebP or GIF image." };
  }

  const uploadKey = avatarUploadKey(currentUser.id, ext);
  const size = await objectSize(uploadKey).catch(() => null);

  if (size === null || size < 1) {
    return { error: "Upload not found." };
  }

  if (size > AVATAR_MAX_BYTES) {
    await deleteObject(uploadKey).catch(() => {});
    return { error: `Image is larger than ${formatBytes(AVATAR_MAX_BYTES)}.` };
  }

  const bytes = await readObject(uploadKey).catch(() => null);
  const normalized = bytes ? await normalizeAvatar(bytes, ext) : null;

  if (!normalized) {
    await deleteObject(uploadKey).catch(() => {});
    return { error: "File is not a valid image." };
  }

  const normalizedKey = avatarStorageKey(
    currentUser.id,
    AVATAR_OUTPUT_EXTENSION,
  );

  try {
    await writeObject(
      normalizedKey,
      normalized,
      AVATAR_MIME_TYPES[AVATAR_OUTPUT_EXTENSION],
    );
  } catch {
    await deleteObject(uploadKey).catch(() => {});
    return { error: "Could not save profile photo." };
  }

  await deleteObject(uploadKey).catch(() => {});

  const previous = parseAvatarUrl(currentUser.image);
  const image = avatarImageUrl(currentUser.id, AVATAR_OUTPUT_EXTENSION);

  try {
    await auth.api.updateUser({
      body: { image },
      headers: await headers(),
    });
  } catch {
    return { error: "Could not save profile photo." };
  }

  if (
    previous &&
    previous.userId === currentUser.id &&
    previous.ext !== AVATAR_OUTPUT_EXTENSION
  ) {
    await deleteObject(avatarStorageKey(currentUser.id, previous.ext)).catch(
      () => {},
    );
  }

  revalidatePath("/settings");
  revalidatePath("/", "layout");

  return { image };
}

export async function removeAvatar(): Promise<{ error?: string }> {
  const currentUser = await requireUser();

  if (!currentUser) {
    return { error: "Unauthorized" };
  }

  const previous = parseAvatarUrl(currentUser.image);

  try {
    await auth.api.updateUser({
      body: { image: null },
      headers: await headers(),
    });
  } catch {
    return { error: "Could not remove profile photo." };
  }

  if (previous && previous.userId === currentUser.id) {
    await deleteObject(avatarStorageKey(currentUser.id, previous.ext)).catch(
      () => {},
    );
  }

  revalidatePath("/settings");
  revalidatePath("/", "layout");

  return {};
}
