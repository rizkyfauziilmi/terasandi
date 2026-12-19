import { fromEvent } from "file-selector";

export type UploadEntry = {
  file: File;
  directory: string[];
};

type FileWithRelativePath = File & {
  relativePath?: string;
  path?: string;
};

function pathSegments(rawPath: string) {
  return rawPath
    .replace(/\\/g, "/")
    .split("/")
    .filter((segment) => segment.length > 0 && segment !== ".");
}

export function uploadEntryFromFile(file: File): UploadEntry {
  const candidate = file as FileWithRelativePath;
  const rawPath =
    (typeof candidate.relativePath === "string" && candidate.relativePath) ||
    candidate.webkitRelativePath ||
    candidate.path ||
    file.name;
  const segments = pathSegments(rawPath);

  return {
    file,
    directory: segments.length > 1 ? segments.slice(0, -1) : [],
  };
}

export async function readUploadEntriesFromDataTransfer(
  dataTransfer: DataTransfer | null,
): Promise<UploadEntry[]> {
  if (!dataTransfer) {
    return [];
  }

  const fallbackFiles = Array.from(dataTransfer.files ?? []);

  try {
    const dropped = await fromEvent({ type: "drop", dataTransfer });
    const entries = dropped.flatMap((item) =>
      item instanceof File ? [uploadEntryFromFile(item)] : [],
    );

    if (entries.length > 0) {
      return entries;
    }
  } catch {
    // Fall back to the top-level files when entry traversal fails.
  }

  return fallbackFiles.map(uploadEntryFromFile);
}
