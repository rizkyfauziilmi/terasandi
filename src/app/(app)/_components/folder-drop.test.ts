import { describe, expect, it } from "vitest";

import { folderDroppableId, parseFolderDroppableId } from "./folder-drop";

describe("folder drop ids", () => {
  it("round-trips root and folder targets", () => {
    expect(folderDroppableId(null)).toBe("folder-drop:root");
    expect(folderDroppableId("folder-1")).toBe("folder-drop:folder-1");
    expect(parseFolderDroppableId("folder-drop:root")).toBeNull();
    expect(parseFolderDroppableId("folder-drop:folder-1")).toBe("folder-1");
  });

  it("ignores unrelated ids", () => {
    expect(parseFolderDroppableId("file:abc")).toBeUndefined();
    expect(parseFolderDroppableId("no-drop:abc")).toBeUndefined();
  });
});
