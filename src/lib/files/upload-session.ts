import pMap from "p-map";

export type UploadStatus =
  "idle" | "queued" | "uploading" | "done" | "error" | "rejected";

export type UploadItem = {
  id: string;
  file: File;
  directory: string[];
  status: UploadStatus;
  progress: number;
  loadedBytes: number;
  error?: string;
};

export type UploadPatch = Partial<
  Pick<UploadItem, "status" | "progress" | "loadedBytes" | "error">
>;

export type UploadCreateResult = {
  error?: string;
  id?: string;
  name?: string;
  url?: string;
  fields?: Record<string, string>;
};

export type UploadCompleteResult = {
  id: string;
  error?: string;
};

export function uploadFolderPathKey(path: readonly string[]) {
  return path.map((segment) => segment.trim().toLowerCase()).join("\u0000");
}

export function uploadItemLabel(item: Pick<UploadItem, "file" | "directory">) {
  return [...item.directory, item.file.name].join("/");
}

export function isUploadable(item: UploadItem) {
  return item.status === "idle" || item.status === "error";
}

export function updateUploadItem(
  items: readonly UploadItem[],
  id: string,
  patch: UploadPatch,
) {
  return items.map((entry) =>
    entry.id === id ? { ...entry, ...patch } : entry,
  );
}

export function queueUploadItems(
  items: readonly UploadItem[],
  targetIds: ReadonlySet<string>,
) {
  return items.map((entry) =>
    targetIds.has(entry.id)
      ? {
          ...entry,
          status: "queued" as const,
          progress: 0,
          loadedBytes: 0,
          error: undefined,
        }
      : entry,
  );
}

export function collectUploadFolderPaths(
  targets: readonly Pick<UploadItem, "directory">[],
) {
  const seen = new Set<string>();
  const paths: string[][] = [];

  for (const target of targets) {
    if (!target.directory.length) continue;

    const key = uploadFolderPathKey(target.directory);

    if (!seen.has(key)) {
      seen.add(key);
      paths.push(target.directory);
    }
  }

  return paths;
}

type UploadSessionOptions = {
  targets: readonly UploadItem[];
  folderId: string | null;
  uploadConcurrency: number;
  onUpdate: (id: string, patch: UploadPatch) => void;
  ensureUploadFolders: (
    destinationId: string | null,
    paths: string[][],
  ) => Promise<{ error?: string; folderIds?: Record<string, string> }>;
  createUploads: (
    inputs: { requestKey: string; name: string; size: number }[],
    folderId: string | null,
  ) => Promise<{
    error?: string;
    results?: Record<string, UploadCreateResult>;
  }>;
  completeUploads: (
    inputs: { id: string; name: string }[],
    folderId: string | null,
  ) => Promise<{
    error?: string;
    results?: Record<string, UploadCompleteResult>;
  }>;
  cancelUploads: (ids: string[]) => Promise<{ error?: string }>;
  postToStorage: (
    url: string,
    fields: Record<string, string>,
    file: File,
    onProgress?: (progress: number, loadedBytes: number) => void,
  ) => Promise<string | undefined>;
};

type AcceptedUpload = {
  target: UploadItem;
  id: string;
  name: string;
  url: string;
  fields: Record<string, string>;
  folderId: string | null;
};

export async function runUploadSession({
  targets,
  folderId,
  uploadConcurrency,
  onUpdate,
  ensureUploadFolders,
  createUploads,
  completeUploads,
  cancelUploads,
  postToStorage,
}: UploadSessionOptions) {
  const folderPaths = collectUploadFolderPaths(targets);
  const folderIdsByKey = new Map<string, string>();

  if (folderPaths.length) {
    try {
      const ensured = await ensureUploadFolders(folderId, folderPaths);

      if (ensured.error || !ensured.folderIds) {
        throw new Error(ensured.error ?? "Could not create upload folders.");
      }

      for (const [key, id] of Object.entries(ensured.folderIds)) {
        folderIdsByKey.set(key, id);
      }
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Could not create upload folders.";

      for (const target of targets) {
        onUpdate(target.id, {
          status: "error",
          progress: 0,
          loadedBytes: 0,
          error: `${uploadItemLabel(target)}: ${message}`,
        });
      }

      return { uploaded: 0, total: targets.length };
    }
  }

  const groups = new Map<string | null, UploadItem[]>();

  for (const target of targets) {
    const targetFolderId = target.directory.length
      ? folderIdsByKey.get(uploadFolderPathKey(target.directory))
      : folderId;

    if (targetFolderId === undefined) {
      onUpdate(target.id, {
        status: "error",
        progress: 0,
        loadedBytes: 0,
        error: `${uploadItemLabel(target)}: Could not create upload folders.`,
      });
      continue;
    }

    const group = groups.get(targetFolderId) ?? [];
    group.push(target);
    groups.set(targetFolderId, group);
  }

  const accepted: AcceptedUpload[] = [];

  for (const [targetFolderId, groupTargets] of groups) {
    try {
      const created = await createUploads(
        groupTargets.map((target) => ({
          requestKey: target.id,
          name: target.file.name,
          size: target.file.size,
        })),
        targetFolderId,
      );

      for (const target of groupTargets) {
        const result = created.results?.[target.id];

        if (
          !result ||
          result.error ||
          !result.id ||
          !result.url ||
          !result.fields
        ) {
          onUpdate(target.id, {
            status: "error",
            progress: 0,
            loadedBytes: 0,
            error: `${uploadItemLabel(target)}: ${
              result?.error ?? created.error ?? "Could not start upload."
            }`,
          });
          continue;
        }

        accepted.push({
          target,
          id: result.id,
          name: result.name ?? target.file.name,
          url: result.url,
          fields: result.fields,
          folderId: targetFolderId,
        });
      }
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not start upload.";

      for (const target of groupTargets) {
        onUpdate(target.id, {
          status: "error",
          progress: 0,
          loadedBytes: 0,
          error: `${uploadItemLabel(target)}: ${message}`,
        });
      }
    }
  }

  const posted = await pMap(
    accepted,
    async (item) => {
      onUpdate(item.target.id, {
        status: "uploading",
        progress: 0,
        loadedBytes: 0,
      });

      const postError = await postToStorage(
        item.url,
        item.fields,
        item.target.file,
        (progress, loadedBytes) =>
          onUpdate(item.target.id, { progress, loadedBytes }),
      ).catch(() => `Could not upload ${uploadItemLabel(item.target)}.`);

      return { item, postError };
    },
    { concurrency: uploadConcurrency },
  );

  const failedPostIds: string[] = [];
  const toComplete: AcceptedUpload[] = [];

  for (const entry of posted) {
    if (entry.postError) {
      failedPostIds.push(entry.item.id);
      onUpdate(entry.item.target.id, {
        status: "error",
        progress: 0,
        loadedBytes: 0,
        error: entry.postError,
      });
    } else {
      toComplete.push(entry.item);
    }
  }

  if (failedPostIds.length) {
    await cancelUploads(failedPostIds).catch(() => {});
  }

  let uploaded = 0;

  if (toComplete.length) {
    const completeGroups = new Map<string | null, AcceptedUpload[]>();

    for (const item of toComplete) {
      const group = completeGroups.get(item.folderId) ?? [];
      group.push(item);
      completeGroups.set(item.folderId, group);
    }

    for (const [targetFolderId, group] of completeGroups) {
      try {
        const completed = await completeUploads(
          group.map((item) => ({ id: item.id, name: item.name })),
          targetFolderId,
        );

        for (const item of group) {
          const result = completed.results?.[item.id];

          if (!result || result.error) {
            onUpdate(item.target.id, {
              status: "error",
              progress: 0,
              loadedBytes: 0,
              error: `${uploadItemLabel(item.target)}: ${
                result?.error ?? "Could not save upload."
              }`,
            });
            continue;
          }

          uploaded += 1;
          onUpdate(item.target.id, {
            status: "done",
            progress: 100,
            loadedBytes: item.target.file.size,
            error: undefined,
          });
        }
      } catch (error) {
        const message =
          error instanceof Error ? error.message : "Could not save upload.";

        for (const item of group) {
          onUpdate(item.target.id, {
            status: "error",
            progress: 0,
            loadedBytes: 0,
            error: `${uploadItemLabel(item.target)}: ${message}`,
          });
        }
      }
    }
  }

  return { uploaded, total: targets.length };
}
