import { describe, expect, it } from "vitest";

import {
  collectFolderSubtreeIds,
  countFolderFiles,
  flattenFolderTree,
  getFolderAncestors,
  getFolderPath,
  getFolderSubtree,
  getTopMostFolderIds,
  indexFoldersByParent,
  isFolderDescendant,
  validateFolderName,
} from "./folder";

type TestFolder = {
  id: string;
  name: string;
  parentId: string | null;
};

const folders: TestFolder[] = [
  { id: "root", name: "Root", parentId: null },
  { id: "a", name: "A", parentId: "root" },
  { id: "a1", name: "A1", parentId: "a" },
  { id: "a2", name: "A2", parentId: "a" },
  { id: "b", name: "B", parentId: "root" },
  { id: "c", name: "C", parentId: "a1" },
];

const cyclic: TestFolder[] = [
  { id: "x", name: "X", parentId: "y" },
  { id: "y", name: "Y", parentId: "x" },
  { id: "z", name: "Z", parentId: "y" },
];

describe("folder tree", () => {
  it("indexes children by parent in input order", () => {
    const index = indexFoldersByParent(folders);

    expect(index.get(null)?.map((folder) => folder.id)).toEqual(["root"]);
    expect(index.get("a")?.map((folder) => folder.id)).toEqual(["a1", "a2"]);
  });

  it("returns a subtree root-first and stops on cycles", () => {
    expect(getFolderSubtree(folders, "a").map((folder) => folder.id)).toEqual([
      "a",
      "a1",
      "c",
      "a2",
    ]);
    expect(getFolderSubtree(folders, "missing")).toEqual([]);
    expect(getFolderSubtree(cyclic, "x").map((folder) => folder.id)).toEqual([
      "x",
      "y",
      "z",
    ]);
  });

  it("collects subtree ids for several roots", () => {
    const ids = collectFolderSubtreeIds(folders, ["a", "a1", "missing"]);

    expect([...ids].sort()).toEqual(["a", "a1", "a2", "c"]);
  });

  it("builds a root-first path and ancestor list", () => {
    expect(getFolderPath(folders, "c").map((folder) => folder.id)).toEqual([
      "root",
      "a",
      "a1",
      "c",
    ]);
    expect(getFolderPath(folders, null)).toEqual([]);
    expect(getFolderPath(folders, "missing")).toEqual([]);
    expect(getFolderAncestors(folders, "c").map((folder) => folder.id)).toEqual(
      ["root", "a", "a1"],
    );
    expect(getFolderAncestors(folders, "root")).toEqual([]);
  });

  it("handles cycles and orphaned parents in paths", () => {
    expect(getFolderPath(cyclic, "x")).toHaveLength(2);
    expect(
      getFolderPath(
        [{ id: "orphan", name: "Orphan", parentId: "ghost" }],
        "orphan",
      ).map((folder) => folder.id),
    ).toEqual(["orphan"]);
  });

  it("checks strict descendant relationships", () => {
    expect(isFolderDescendant(folders, "c", "a")).toBe(true);
    expect(isFolderDescendant(folders, "a", "a")).toBe(false);
    expect(isFolderDescendant(folders, "a", "c")).toBe(false);
    expect(isFolderDescendant(folders, "missing", "a")).toBe(false);
  });

  it("keeps only the outer roots when selections are nested", () => {
    expect(
      getTopMostFolderIds(folders, ["a1", "c", "a", "b", "missing", "a1"]),
    ).toEqual(["a", "b"]);
  });

  it("flattens options while omitting or excluding folders", () => {
    expect(
      flattenFolderTree(folders).map(({ folder, depth }) => [folder.id, depth]),
    ).toEqual([
      ["root", 0],
      ["a", 1],
      ["a1", 2],
      ["c", 3],
      ["a2", 2],
      ["b", 1],
    ]);

    expect(
      flattenFolderTree(folders, {
        omittedIds: new Set(["a"]),
      }).map(({ folder }) => folder.id),
    ).toEqual(["root", "a1", "c", "a2", "b"]);

    expect(
      flattenFolderTree(folders, {
        excludedIds: new Set(["a"]),
      }).map(({ folder }) => folder.id),
    ).toEqual(["root", "b"]);
  });

  it("sums file counts recursively", () => {
    const totals = countFolderFiles(
      folders,
      new Map([
        ["root", 1],
        ["a", 2],
        ["a1", 3],
        ["a2", 5],
        ["b", 6],
        ["c", 4],
      ]),
    );

    expect(totals.get("c")).toBe(4);
    expect(totals.get("a1")).toBe(7);
    expect(totals.get("a")).toBe(14);
    expect(totals.get("root")).toBe(21);
    expect(totals.get("b")).toBe(6);
  });

  it("validates folder names", () => {
    expect(validateFolderName("  Photos  ")).toEqual({ name: "Photos" });
    expect(validateFolderName("..")).toHaveProperty("error");
    expect(validateFolderName("a/b")).toHaveProperty("error");
    expect(validateFolderName("a\u0000b")).toHaveProperty("error");
    expect(validateFolderName("x".repeat(256))).toHaveProperty("error");
  });
});
