import { describe, expect, it } from "vitest";

import { planFolderArchiveEntries } from "./folder-archive";

const updatedAt = "2026-01-01T00:00:00.000Z";

const root = {
  id: "root",
  name: "Project",
  parentId: null,
  updatedAt,
};

describe("folder archive plan", () => {
  it("builds ordered directory and file entries with collisions resolved", () => {
    const plan = planFolderArchiveEntries({
      root,
      folders: [
        root,
        { id: "a", name: "A", parentId: "root", updatedAt },
        { id: "a1", name: "A1", parentId: "a", updatedAt },
      ],
      files: [
        {
          id: "f1",
          folderId: "root",
          name: "notes.txt",
          storageKey: "s1",
          updatedAt: new Date(updatedAt),
        },
        {
          id: "f2",
          folderId: "root",
          name: "notes.txt",
          storageKey: "s2",
          updatedAt: new Date(updatedAt),
        },
        {
          id: "f3",
          folderId: "root",
          name: "A",
          storageKey: "s3",
          updatedAt: new Date(updatedAt),
        },
        {
          id: "f4",
          folderId: "a",
          name: "inside.txt",
          storageKey: "s4",
          updatedAt: new Date(updatedAt),
        },
      ],
    });

    expect(
      plan.map((entry) => [
        entry.kind,
        entry.path,
        entry.kind === "file" ? entry.storageKey : null,
      ]),
    ).toEqual([
      ["directory", "Project/", null],
      ["directory", "Project/A/", null],
      ["directory", "Project/A/A1/", null],
      ["file", "Project/A/inside.txt", "s4"],
      ["file", "Project/A (2)", "s3"],
      ["file", "Project/notes.txt", "s1"],
      ["file", "Project/notes (2).txt", "s2"],
    ]);
    expect(plan[0].updatedAt).toEqual(new Date(updatedAt));
  });

  it("sanitizes invalid folder and file names", () => {
    const plan = planFolderArchiveEntries({
      root: { ...root, name: ".." },
      folders: [root, { id: "bad", name: "a/b", parentId: "root", updatedAt }],
      files: [
        {
          id: "f",
          folderId: "bad",
          name: "..",
          storageKey: "s",
          updatedAt: new Date(updatedAt),
        },
      ],
    });

    expect(plan.map((entry) => entry.path)).toEqual([
      "untitled/",
      "untitled/a-b/",
      "untitled/a-b/untitled",
    ]);
  });
});
