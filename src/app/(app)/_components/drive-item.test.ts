import { describe, expect, it } from "vitest";

import { driveItemTarget, type DriveItem } from "./drive-item";

describe("driveItemTarget", () => {
  it("projects folders and files to their id, name, and kind", () => {
    const folder: DriveItem = {
      kind: "folder",
      record: {
        id: "folder-1",
        name: "Docs",
        parentId: null,
        deletedAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        fileCount: 0,
      },
    };
    const file: DriveItem = {
      kind: "file",
      record: {
        id: "file-1",
        folderId: null,
        name: "notes.txt",
        mimeType: "text/plain",
        size: 10,
        shareToken: null,
        shareExpiresAt: null,
        sharePassword: false,
        starredAt: null,
        lastViewedAt: null,
        deletedAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    };

    expect(driveItemTarget(folder)).toEqual({
      id: "folder-1",
      name: "Docs",
      kind: "folder",
    });
    expect(driveItemTarget(file)).toEqual({
      id: "file-1",
      name: "notes.txt",
      kind: "file",
    });
  });
});
