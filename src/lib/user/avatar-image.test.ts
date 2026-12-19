import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { AVATAR_MAX_BYTES } from "./avatar";
import { AVATAR_OUTPUT_PIXELS, normalizeAvatar } from "./avatar-image";

describe("normalizeAvatar", () => {
  it("re-encodes a valid image to a square WebP", async () => {
    const input = await sharp({
      create: {
        width: 1200,
        height: 600,
        channels: 3,
        background: "#336699",
      },
    })
      .png()
      .toBuffer();

    const output = await normalizeAvatar(input, "png");

    expect(output).not.toBeNull();
    const metadata = await sharp(output as Buffer).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.width).toBe(AVATAR_OUTPUT_PIXELS);
    expect(metadata.height).toBe(AVATAR_OUTPUT_PIXELS);
  });

  it("rejects mismatched types, invalid bytes, and oversized input", async () => {
    const jpeg = await sharp({
      create: {
        width: 32,
        height: 32,
        channels: 3,
        background: "#ffffff",
      },
    })
      .jpeg()
      .toBuffer();

    expect(await normalizeAvatar(jpeg, "png")).toBeNull();
    expect(
      await normalizeAvatar(Buffer.from("not an image"), "png"),
    ).toBeNull();
    expect(
      await normalizeAvatar(Buffer.alloc(AVATAR_MAX_BYTES + 1, 1), "png"),
    ).toBeNull();
  });
});
