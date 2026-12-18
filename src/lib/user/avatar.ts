export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;

export const AVATAR_EXTENSIONS = ["png", "jpg", "webp", "gif"] as const;
export type AvatarExtension = (typeof AVATAR_EXTENSIONS)[number];

// Every accepted upload is re-encoded to WebP before it is served.
export const AVATAR_OUTPUT_EXTENSION: AvatarExtension = "webp";

export const AVATAR_MIME_TYPES: Record<AvatarExtension, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
};

export const AVATAR_ACCEPT = AVATAR_EXTENSIONS.map(
  (ext) => AVATAR_MIME_TYPES[ext],
).join(",");

const MIME_TO_EXTENSION: Record<string, AvatarExtension> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export function avatarExtensionForMime(mime: string) {
  return MIME_TO_EXTENSION[mime] ?? null;
}

export function parseAvatarExtension(value: string) {
  return (AVATAR_EXTENSIONS as readonly string[]).includes(value)
    ? (value as AvatarExtension)
    : null;
}

// Stored under the owner's prefix so the user-removal prefix delete clears it
// together with the user's files. File ids are UUIDs, so "avatar" cannot clash.
export function avatarStorageKey(userId: string, ext: AvatarExtension) {
  return `${userId}/avatar.${ext}`;
}

// Temporary key for the raw browser upload; completeAvatarUpload normalizes it
// into avatarStorageKey so an invalid upload cannot overwrite the live photo.
export function avatarUploadKey(userId: string, ext: AvatarExtension) {
  return `${userId}/avatar-upload.${ext}`;
}

export function avatarImageUrl(
  userId: string,
  ext: AvatarExtension,
  version = Date.now(),
) {
  return `/api/avatars/${userId}/${ext}?v=${version}`;
}

const AVATAR_URL_PATTERN =
  /^\/api\/avatars\/([A-Za-z0-9_-]{1,64})\/(png|jpg|webp|gif)(?:\?v=\d+)?$/;

export function parseAvatarUrl(url: string | null | undefined) {
  if (!url) {
    return null;
  }

  const match = AVATAR_URL_PATTERN.exec(url);

  if (!match) {
    return null;
  }

  return {
    userId: match[1],
    ext: match[2] as AvatarExtension,
  };
}
