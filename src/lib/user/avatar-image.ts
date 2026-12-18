import { fileTypeFromBuffer } from "file-type";
import sharp from "sharp";

import { AVATAR_MAX_BYTES, type AvatarExtension } from "./avatar";

export const AVATAR_OUTPUT_PIXELS = 512;
const AVATAR_WEBP_QUALITY = 82;

// Allow large phone photos while rejecting decompression bombs.
const MAX_INPUT_PIXELS = 64 * 1024 * 1024;

// Verifies the bytes are the declared image type, decodes them for real, then
// re-encodes to a small WebP without metadata. Returns null for invalid input.
export async function normalizeAvatar(
  input: Uint8Array,
  expectedExt: AvatarExtension,
) {
  if (input.byteLength > AVATAR_MAX_BYTES) {
    return null;
  }

  const detected = await fileTypeFromBuffer(input);

  if (
    !detected ||
    detected.ext !== expectedExt ||
    !detected.mime.startsWith("image/")
  ) {
    return null;
  }

  try {
    return await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
      .rotate()
      .resize({
        width: AVATAR_OUTPUT_PIXELS,
        height: AVATAR_OUTPUT_PIXELS,
        fit: "cover",
        withoutEnlargement: true,
      })
      .webp({ quality: AVATAR_WEBP_QUALITY })
      .toBuffer();
  } catch {
    return null;
  }
}
