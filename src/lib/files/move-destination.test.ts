import { describe, expect, it } from "vitest";

import {
  canMoveToFolder,
  getMoveDestinations,
  validateMoveTarget,
} from "./move-destination";

type TestFolder = {
  id: string;
  name: string;
  parentId: string | null;
};

const folders: TestFolder[] = [
  { id: "a", name: "A", parentId: null },
  { id: "a1", name: "A1", parentId: "a" },
  { id: "a2", name: "A2", parentId: "a1" },
  { id: "b", name: "B", parentId: null },
];

describe("move destination", () => {
  it("excludes moved subtrees and the current folder from options", () => {
    const result = getMoveDestinations(folders, ["a1"], "b");

    expect(result.excludedIds).toEqual(new Set(["a1", "a2"]));
    expect(result.options.map((option) => option.id)).toEqual(["a"]);
    expect(result.rootSelectable).toBe(true);
    expect(result.defaultTarget).toBeNull();
    expect(result.hasDestinations).toBe(true);
  });

  it("omits root at the top level and defaults to the first folder", () => {
    const result = getMoveDestinations(folders, [], null);

    expect(result.rootSelectable).toBe(false);
    expect(result.options.map((option) => option.id)).toEqual([
      "a",
      "a1",
      "a2",
      "b",
    ]);
    expect(result.defaultTarget).toBe("a");
  });

  it("checks drag legality against the folder tree", () => {
    expect(canMoveToFolder(folders, [], null, null)).toBe(false);
    expect(canMoveToFolder(folders, [], null, "a")).toBe(true);
    expect(canMoveToFolder(folders, [], "b", "b")).toBe(false);
    expect(canMoveToFolder(folders, [], "missing", "a")).toBe(false);
    expect(canMoveToFolder(folders, ["a1"], "a2", "b")).toBe(false);
    expect(canMoveToFolder(folders, ["a1"], "b", "a")).toBe(true);
  });

  it("validates server move targets", () => {
    expect(validateMoveTarget(folders, [], null)).toBeNull();
    expect(validateMoveTarget(folders, ["a"], "a")).toBe(
      "Cannot move a folder into itself or its subfolder.",
    );
    expect(validateMoveTarget(folders, ["a"], "a2")).toBe(
      "Cannot move a folder into itself or its subfolder.",
    );
    expect(validateMoveTarget(folders, ["a", "a2"], "b")).toBe(
      "Cannot move a folder and its subfolder together.",
    );
    expect(validateMoveTarget(folders, [], "missing")).toBe("Folder not found");
  });
});
