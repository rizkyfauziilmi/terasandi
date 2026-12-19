import { describe, expect, it } from "vitest";

import {
  reconcileTrashItems,
  splitTrashItems,
  trashRowId,
  type TrashItem,
} from "./trash-item";

function fileItem(id: string): TrashItem {
  return {
    kind: "file",
    record: {
      id,
      folderId: null,
      name: `${id}.txt`,
      mimeType: "text/plain",
      size: 1,
      shareToken: null,
      shareExpiresAt: null,
      sharePassword: false,
      starredAt: null,
      lastViewedAt: null,
      deletedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  };
}

function folderItem(id: string): TrashItem {
  return {
    kind: "folder",
    record: {
      id,
      name: id,
      parentId: null,
      deletedAt: "2026-01-01T00:00:00.000Z",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    },
  };
}

describe("trash items", () => {
  it("builds stable row ids and splits ids by kind", () => {
    const items = [fileItem("f1"), folderItem("d1"), fileItem("f2")];

    expect(items.map(trashRowId)).toEqual(["file:f1", "folder:d1", "file:f2"]);
    expect(splitTrashItems(items)).toEqual({
      fileIds: ["f1", "f2"],
      folderIds: ["d1"],
    });
  });

  it("keeps only targets the server resolved", () => {
    const items = [fileItem("f1"), folderItem("d1")];

    expect(reconcileTrashItems(items, ["d1", "missing"])).toEqual([items[1]]);
    expect(reconcileTrashItems(items, [])).toEqual([]);
  });
});
