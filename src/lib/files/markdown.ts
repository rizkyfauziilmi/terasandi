import { extensionOf } from "@/lib/files/record";

const RENDERABLE_MARKDOWN_EXTENSIONS = new Set([
  "markdown",
  "md",
  "mdown",
  "mkd",
  "mkdn",
]);

const RENDERABLE_MARKDOWN_MIME_TYPES = new Set([
  "text/markdown",
  "text/x-markdown",
]);

// MDX stays source-only: rendering it would mean executing JSX/imports.
export function canRenderMarkdown(name: string, mimeType: string) {
  const extension = extensionOf(name.toLowerCase());

  if (extension) {
    return RENDERABLE_MARKDOWN_EXTENSIONS.has(extension);
  }

  const mime = mimeType.split(";")[0].trim().toLowerCase();

  return RENDERABLE_MARKDOWN_MIME_TYPES.has(mime);
}
