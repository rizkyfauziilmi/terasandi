import { describe, expect, it } from "vitest";

import {
  collectUploadFolderPaths,
  runUploadSession,
  uploadFolderPathKey,
  type UploadItem,
  type UploadPatch,
} from "./upload-session";

function uploadItem(
  id: string,
  directory: string[] = [],
  status: UploadItem["status"] = "idle",
): UploadItem {
  return {
    id,
    file: { name: `${id}.txt`, size: 10 } as File,
    directory,
    status,
    progress: 0,
    loadedBytes: 0,
  };
}

describe("upload session", () => {
  it("dedupes folder paths with one case-insensitive key helper", () => {
    const paths = collectUploadFolderPaths([
      { directory: ["Photos"] },
      { directory: [] },
      { directory: ["photos"] },
      { directory: ["Docs", "2024"] },
    ]);

    expect(paths).toEqual([["Photos"], ["Docs", "2024"]]);
    expect(uploadFolderPathKey([" Docs ", "2024"])).toBe(
      uploadFolderPathKey(["docs", "2024"]),
    );
  });

  it("runs folder resolution, create, post, and complete with keyed results", async () => {
    const updates: { id: string; patch: UploadPatch }[] = [];
    const createCalls: { keys: string[]; folderId: string | null }[] = [];
    const directoryKey = uploadFolderPathKey(["Photos"]);

    const result = await runUploadSession({
      targets: [uploadItem("root"), uploadItem("nested", ["Photos"])],
      folderId: "root-folder",
      uploadConcurrency: 2,
      onUpdate: (id, patch) => {
        updates.push({ id, patch });
      },
      ensureUploadFolders: async () => ({
        folderIds: { [directoryKey]: "folder-1" },
      }),
      createUploads: async (inputs, folderId) => {
        createCalls.push({
          keys: inputs.map((input) => input.requestKey),
          folderId,
        });
        return {
          results: Object.fromEntries(
            inputs.map((input) => [
              input.requestKey,
              {
                id: `file-${input.requestKey}`,
                name: input.name,
                url: `https://upload/${input.requestKey}`,
                fields: { key: input.requestKey },
              },
            ]),
          ),
        };
      },
      completeUploads: async (inputs) => ({
        results: Object.fromEntries(
          inputs.map((input) => [input.id, { id: input.id }]),
        ),
      }),
      cancelUploads: async () => ({}),
      postToStorage: async () => undefined,
    });

    expect(result).toEqual({ uploaded: 2, total: 2 });
    expect(createCalls).toEqual([
      { keys: ["root"], folderId: "root-folder" },
      { keys: ["nested"], folderId: "folder-1" },
    ]);
    expect(
      updates
        .filter((update) => update.patch.status === "done")
        .map((update) => update.id)
        .sort(),
    ).toEqual(["nested", "root"]);
  });

  it("cancels failed posts and reports the error without completing them", async () => {
    const updates: { id: string; patch: UploadPatch }[] = [];
    const cancelled: string[][] = [];
    const completedIds: string[] = [];

    await runUploadSession({
      targets: [uploadItem("good"), uploadItem("bad")],
      folderId: null,
      uploadConcurrency: 1,
      onUpdate: (id, patch) => {
        updates.push({ id, patch });
      },
      ensureUploadFolders: async () => ({ folderIds: {} }),
      createUploads: async (inputs) => ({
        results: Object.fromEntries(
          inputs.map((input) => [
            input.requestKey,
            {
              id: `file-${input.requestKey}`,
              url: `https://upload/${input.requestKey}`,
              fields: {},
            },
          ]),
        ),
      }),
      completeUploads: async (inputs) => {
        completedIds.push(...inputs.map((input) => input.id));
        return {
          results: Object.fromEntries(
            inputs.map((input) => [input.id, { id: input.id }]),
          ),
        };
      },
      cancelUploads: async (ids) => {
        cancelled.push(ids);
        return {};
      },
      postToStorage: async (url) =>
        url.endsWith("/bad") ? "Storage failed." : undefined,
    });

    expect(cancelled).toEqual([["file-bad"]]);
    expect(completedIds).toEqual(["file-good"]);
    expect(
      updates.find(
        (update) => update.id === "bad" && update.patch.status === "error",
      )?.patch.error,
    ).toBe("Storage failed.");
  });

  it("marks every target failed when folders cannot be created", async () => {
    const updates: { id: string; patch: UploadPatch }[] = [];
    let created = false;

    const result = await runUploadSession({
      targets: [uploadItem("nested", ["Photos"])],
      folderId: null,
      uploadConcurrency: 1,
      onUpdate: (id, patch) => {
        updates.push({ id, patch });
      },
      ensureUploadFolders: async () => ({ error: "Folder name invalid." }),
      createUploads: async () => {
        created = true;
        return { results: {} };
      },
      completeUploads: async () => ({ results: {} }),
      cancelUploads: async () => ({}),
      postToStorage: async () => undefined,
    });

    expect(result).toEqual({ uploaded: 0, total: 1 });
    expect(created).toBe(false);
    expect(updates).toContainEqual({
      id: "nested",
      patch: {
        status: "error",
        progress: 0,
        loadedBytes: 0,
        error: "Photos/nested.txt: Folder name invalid.",
      },
    });
  });
});
