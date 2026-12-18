import mime from "mime";

// Thin wrappers around the `mime` database so callers never hand-maintain
// extension ↔ MIME tables.
export function mimeTypeForExtension(extension: string) {
  return mime.getType(extension) ?? "application/octet-stream";
}

export function extensionForMimeType(mimeType: string) {
  return mime.getExtension(mimeType) ?? null;
}
