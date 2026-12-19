import { describe, expect, it } from "vitest";

import { canRenderMarkdown } from "./markdown";

describe("canRenderMarkdown", () => {
  it("renders markdown extensions and keeps mdx source-only", () => {
    expect(canRenderMarkdown("README.md", "text/plain")).toBe(true);
    expect(canRenderMarkdown("notes.MARKDOWN", "text/plain")).toBe(true);
    expect(canRenderMarkdown("component.mdx", "text/plain")).toBe(false);
  });

  it("falls back to the MIME type when there is no extension", () => {
    expect(canRenderMarkdown("README", "text/markdown; charset=utf-8")).toBe(
      true,
    );
    expect(canRenderMarkdown("README", "text/x-markdown")).toBe(true);
    expect(canRenderMarkdown("README", "text/plain")).toBe(false);
    expect(canRenderMarkdown("file.md.txt", "text/plain")).toBe(false);
  });
});
