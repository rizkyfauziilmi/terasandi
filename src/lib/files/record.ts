import {
  ArchiveIcon,
  FileIcon,
  FileImageIcon,
  FileMusicIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileVideoIcon,
  type LucideIcon,
} from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export type FileKind =
  "archive" | "audio" | "image" | "pdf" | "sheet" | "text" | "video";

export type FileRecord = {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  shareToken: string | null;
  shareExpiresAt: string | null;
  sharePassword: boolean;
  starredAt: string | null;
  lastViewedAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export const FILE_TOAST_ID = "drive-home";

export const SHARE_TOKEN_PATTERN = /^[A-Za-z0-9_-]{32}$/;

export const SHARE_EXPIRY_OPTIONS = [
  { days: 1, label: "24 hours" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
] as const;

export const SHARE_PASSWORD_MIN = 8;
export const SHARE_PASSWORD_MAX = 128;
export const FILE_DATE_FORMAT = new Intl.DateTimeFormat("en", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

export function shareExpiryLabel(expiresAt: string | null) {
  if (!expiresAt) {
    return "Never";
  }

  const date = new Date(expiresAt);
  const distance = formatDistanceToNow(date, { addSuffix: true });

  return date.getTime() <= Date.now()
    ? `Expired ${distance}`
    : `Expires ${distance}`;
}

export const FILE_ICONS: Record<FileKind, LucideIcon> = {
  archive: ArchiveIcon,
  audio: FileMusicIcon,
  image: FileImageIcon,
  pdf: FileTextIcon,
  sheet: FileSpreadsheetIcon,
  text: FileIcon,
  video: FileVideoIcon,
};

export type PreviewKind =
  "audio" | "image" | "pdf" | "text" | "unsupported" | "video";

export const PREVIEW_TEXT_BYTES = 256 * 1024;

export const BYTES_PER_GB = 1024 ** 3;
export const MAX_STORAGE_QUOTA_GB = 1048576;
export const MAX_UPLOAD_SIZE_GB = 1024;
export const MAX_STORAGE_CAPACITY_GB = 1048576;

const UNSAFE_NAME_CHARS = /[/\\\u0000-\u001f\u007f]/g;
const MIME_TYPE = /^[\w.+-]+\/[\w.+-]+$/;

export function safeMimeType(mimeType: string) {
  return MIME_TYPE.test(mimeType) ? mimeType : "application/octet-stream";
}

export function sanitizeFileName(name: string) {
  const cleaned = name.replace(UNSAFE_NAME_CHARS, "-").trim().slice(0, 255);

  return cleaned || "untitled";
}

export function extensionOf(name: string) {
  const dot = name.lastIndexOf(".");

  if (dot <= 0 || dot === name.length - 1) {
    return null;
  }

  return name.slice(dot + 1).toLowerCase();
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) {
    return `${bytes} B`;
  }

  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  return `${value >= 10 ? Math.round(value) : value.toFixed(1)} ${units[unit]}`;
}

export function fileKindFromMime(mimeType: string): FileKind {
  if (mimeType === "application/pdf") {
    return "pdf";
  }

  if (mimeType.startsWith("image/")) {
    return "image";
  }

  if (mimeType.startsWith("video/")) {
    return "video";
  }

  if (mimeType.startsWith("audio/")) {
    return "audio";
  }

  if (mimeType.startsWith("text/")) {
    return "text";
  }

  if (
    mimeType.includes("zip") ||
    mimeType.includes("tar") ||
    mimeType.includes("compressed") ||
    mimeType.includes("rar") ||
    mimeType.includes("7z")
  ) {
    return "archive";
  }

  if (mimeType.includes("spreadsheet") || mimeType.includes("csv")) {
    return "sheet";
  }

  return "text";
}

export function previewKindFromMime(mimeType: string): PreviewKind {
  if (mimeType === "application/pdf") {
    return "pdf";
  }

  // SVG is markup, so show its source instead of rendering it.
  if (mimeType === "image/svg+xml") {
    return "text";
  }

  if (mimeType.startsWith("image/")) {
    return "image";
  }

  if (mimeType.startsWith("video/")) {
    return "video";
  }

  if (mimeType.startsWith("audio/")) {
    return "audio";
  }

  if (
    mimeType.startsWith("text/") ||
    mimeType.includes("json") ||
    mimeType.includes("xml") ||
    mimeType.includes("javascript") ||
    mimeType.includes("yaml") ||
    mimeType.includes("csv")
  ) {
    return "text";
  }

  return "unsupported";
}

export function contentDisposition(
  disposition: "attachment" | "inline",
  name: string,
) {
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );

  return `${disposition}; filename*=UTF-8''${encoded}`;
}

// Served as attachment, but HTML and SVG could still execute if a browser
// renders them inline. Force a neutral type for those.
export function isInlineUnsafeMime(mimeType: string) {
  return (
    mimeType === "text/html" ||
    mimeType === "application/xhtml+xml" ||
    mimeType === "image/svg+xml" ||
    mimeType === "text/xml" ||
    mimeType === "application/xml"
  );
}

// What a presigned read URL should report: inline only for types the browser
// can render safely.
export function readResponse(mimeType: string, name: string, inline: boolean) {
  const safeMime = safeMimeType(mimeType);
  const renderable =
    !isInlineUnsafeMime(safeMime) &&
    previewKindFromMime(safeMime) !== "unsupported";

  return inline && renderable
    ? {
        contentType: safeMime,
        contentDisposition: contentDisposition("inline", name),
      }
    : {
        contentType: "application/octet-stream",
        contentDisposition: contentDisposition("attachment", name),
      };
}

export function serializeFile(row: {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  shareToken: string | null;
  shareExpiresAt: Date | null;
  sharePassword: boolean;
  starredAt: Date | null;
  lastViewedAt: Date | null;
  deletedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}): FileRecord {
  return {
    id: row.id,
    name: row.name,
    mimeType: row.mimeType,
    size: row.size,
    shareToken: row.shareToken,
    shareExpiresAt: row.shareExpiresAt?.toISOString() ?? null,
    sharePassword: row.sharePassword,
    starredAt: row.starredAt?.toISOString() ?? null,
    lastViewedAt: row.lastViewedAt?.toISOString() ?? null,
    deletedAt: row.deletedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}
