import { describe, expect, it } from "vitest";

import { renameFileSchema } from "./rename-file-schema";

describe("renameFileSchema", () => {
  it("trims a valid name", () => {
    expect(renameFileSchema.parse({ name: "  notes.txt  " })).toEqual({
      name: "notes.txt",
    });
  });

  it("rejects blank and overlong names", () => {
    expect(renameFileSchema.safeParse({ name: "   " }).success).toBe(false);
    expect(renameFileSchema.safeParse({ name: "a".repeat(256) }).success).toBe(
      false,
    );
  });
});
