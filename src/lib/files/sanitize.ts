import sanitize from "sanitize-filename";

const MAX_FILE_NAME_LENGTH = 255;

export function sanitizeFileName(name: string) {
  const cleaned = sanitize(name, { replacement: "-" })
    .trim()
    .slice(0, MAX_FILE_NAME_LENGTH);

  return cleaned || "untitled";
}
