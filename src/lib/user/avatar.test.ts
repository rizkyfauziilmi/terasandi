import { describe, expect, it } from "vitest";

import {
  AVATAR_EXTENSIONS,
  AVATAR_MIME_TYPES,
  avatarExtensionForMime,
  avatarImageUrl,
  avatarStorageKey,
  avatarUploadKey,
  parseAvatarExtension,
  parseAvatarUrl,
} from "./avatar";

describe("avatar helpers", () => {
  it("maps accepted image MIME types to stored extensions", () => {
    expect(AVATAR_EXTENSIONS).toEqual(["png", "jpg", "webp", "gif"]);
    expect(avatarExtensionForMime("image/png")).toBe("png");
    expect(avatarExtensionForMime("image/jpeg")).toBe("jpg");
    expect(avatarExtensionForMime("image/svg+xml")).toBeNull();
    expect(avatarExtensionForMime("application/pdf")).toBeNull();
  });

  it("validates extension strings", () => {
    expect(parseAvatarExtension("webp")).toBe("webp");
    expect(parseAvatarExtension("jpeg")).toBeNull();
  });

  it("round-trips avatar URLs and ignores foreign ones", () => {
    const url = avatarImageUrl("user-1", "webp", 123);

    expect(url).toBe("/api/avatars/user-1/webp?v=123");
    expect(parseAvatarUrl(url)).toEqual({
      userId: "user-1",
      ext: "webp",
    });
    expect(parseAvatarUrl("/api/avatars/user-1/webp")).toEqual({
      userId: "user-1",
      ext: "webp",
    });
    expect(parseAvatarUrl("https://example.com/a.png")).toBeNull();
    expect(parseAvatarUrl("/api/avatars/user-1/svg")).toBeNull();
    expect(parseAvatarUrl(null)).toBeNull();
  });

  it("keeps avatar objects under the owner prefix", () => {
    expect(avatarStorageKey("user-1", "webp")).toBe("user-1/avatar.webp");
    expect(avatarUploadKey("user-1", "png")).toBe("user-1/avatar-upload.png");
    expect(AVATAR_MIME_TYPES.webp).toBe("image/webp");
  });
});
