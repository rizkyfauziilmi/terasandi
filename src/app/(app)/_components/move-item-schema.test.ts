import { describe, expect, it } from "vitest";

import { moveItemSchema } from "./move-item-schema";

describe("moveItemSchema", () => {
  it("allows the root or a folder id", () => {
    expect(moveItemSchema.parse({ targetFolderId: null })).toEqual({
      targetFolderId: null,
    });
    expect(moveItemSchema.parse({ targetFolderId: "folder-id" })).toEqual({
      targetFolderId: "folder-id",
    });
  });

  it("rejects an empty folder id", () => {
    expect(moveItemSchema.safeParse({ targetFolderId: "" }).success).toBe(
      false,
    );
  });
});
