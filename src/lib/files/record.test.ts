import { describe, expect, it } from "vitest";

import {
  contentDisposition,
  extensionOf,
  fileKindFromMime,
  formatBytes,
  isInlineUnsafeMime,
  previewKindFromMime,
  readResponse,
  safeMimeType,
  serializeFile,
} from "./record";

describe("file record helpers", () => {
  it("derives the lowercase extension only when the name has one", () => {
    expect(extensionOf("photo.JPG")).toBe("jpg");
    expect(extensionOf("archive.tar.gz")).toBe("gz");
    expect(extensionOf(".env")).toBeNull();
    expect(extensionOf("README")).toBeNull();
    expect(extensionOf("trailing.")).toBeNull();
  });

  it("falls back to octet-stream for malformed MIME types", () => {
    expect(safeMimeType("text/plain")).toBe("text/plain");
    expect(safeMimeType("not a mime")).toBe("application/octet-stream");
  });

  it("classifies file kinds and preview kinds", () => {
    expect(fileKindFromMime("application/pdf")).toBe("pdf");
    expect(fileKindFromMime("image/png")).toBe("image");
    expect(fileKindFromMime("application/zip")).toBe("archive");
    expect(fileKindFromMime("text/csv")).toBe("text");
    expect(
      fileKindFromMime(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      ),
    ).toBe("sheet");

    expect(previewKindFromMime("image/svg+xml")).toBe("text");
    expect(previewKindFromMime("application/json")).toBe("text");
    expect(previewKindFromMime("application/octet-stream")).toBe("unsupported");
  });

  it("only renders safe types inline", () => {
    expect(readResponse("text/html", "x.html", true).contentType).toBe(
      "application/octet-stream",
    );
    expect(readResponse("image/png", "x.png", true)).toEqual({
      contentType: "image/png",
      contentDisposition: "inline; filename*=UTF-8''x.png",
    });
    expect(readResponse("image/png", "x.png", false).contentDisposition).toBe(
      "attachment; filename*=UTF-8''x.png",
    );
    expect(isInlineUnsafeMime("application/xml")).toBe(true);
    expect(isInlineUnsafeMime("text/plain")).toBe(false);
  });

  it("encodes filenames in the content disposition", () => {
    expect(contentDisposition("attachment", "a'b c.txt")).toBe(
      "attachment; filename*=UTF-8''a%27b%20c.txt",
    );
  });

  it("formats sizes and serializes dates to ISO strings", () => {
    expect(formatBytes(1536)).toBe("1.5 KB");

    const date = new Date("2026-01-01T00:00:00.000Z");
    const record = serializeFile({
      id: "id",
      folderId: null,
      name: "a.txt",
      mimeType: "text/plain",
      size: 1,
      shareToken: null,
      shareExpiresAt: date,
      sharePassword: false,
      starredAt: null,
      lastViewedAt: null,
      deletedAt: null,
      createdAt: date,
      updatedAt: date,
    });

    expect(record.shareExpiresAt).toBe(date.toISOString());
    expect(record.createdAt).toBe(date.toISOString());
    expect(record.starredAt).toBeNull();
  });
});
