import { describe, expect, it } from "vitest";

import {
  readUploadEntriesFromDataTransfer,
  uploadEntryFromFile,
} from "./upload-entries";

describe("upload entries", () => {
  it("keeps relative directory segments from browser folder uploads", () => {
    const file = new File(["hello"], "notes.txt", { type: "text/plain" });
    Object.defineProperty(file, "webkitRelativePath", {
      value: "Docs/2026/notes.txt",
    });

    expect(uploadEntryFromFile(file)).toEqual({
      file,
      directory: ["Docs", "2026"],
    });
  });

  it("normalizes backslashes, dots, and plain filenames", () => {
    const plain = new File(["x"], "photo.jpg");
    expect(uploadEntryFromFile(plain).directory).toEqual([]);

    const relative = new File(["x"], "photo.jpg");
    Object.defineProperty(relative, "relativePath", {
      value: ".\\Trip\\photo.jpg",
    });
    expect(uploadEntryFromFile(relative).directory).toEqual(["Trip"]);
  });

  it("returns an empty list when no data transfer is supplied", async () => {
    expect(await readUploadEntriesFromDataTransfer(null)).toEqual([]);
  });
});
