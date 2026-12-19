import { describe, expect, it } from "vitest";

import {
  MAX_HIGHLIGHT_CHARS,
  MAX_HIGHLIGHT_LINES,
  highlightText,
  languageForFence,
  languageForFile,
  shouldHighlight,
} from "./highlight";

describe("highlight helpers", () => {
  it("maps filenames, extensions, MIME types, and suffixes to languages", () => {
    expect(languageForFile("Dockerfile", "text/plain")).toBe("dockerfile");
    expect(languageForFile(".env", "text/plain")).toBe("ini");
    expect(languageForFile("README.md", "text/plain")).toBe("markdown");
    expect(languageForFile("data.json", "application/octet-stream")).toBe(
      "json",
    );
    expect(languageForFile("blob.bin", "application/vnd.api+json")).toBe(
      "json",
    );
    expect(languageForFile("blob.bin", "application/atom+xml")).toBe("xml");
    expect(languageForFile("blob.bin", "application/x-unknown")).toBeNull();
  });

  it("resolves fence hints through aliases and extensions", () => {
    expect(languageForFence(null)).toBeNull();
    expect(languageForFence("")).toBeNull();
    expect(languageForFence("TS")).toBe("typescript");
    expect(languageForFence("c++")).toBe("cpp");
    expect(languageForFence("shell")).toBe("bash");
    expect(languageForFence("py")).toBe("python");
    expect(languageForFence("unknown")).toBeNull();
  });

  it("skips highlighting for empty, huge, or very long text", () => {
    expect(shouldHighlight("")).toBe(false);
    expect(shouldHighlight("a".repeat(MAX_HIGHLIGHT_CHARS + 1))).toBe(false);
    expect(shouldHighlight("a".repeat(MAX_HIGHLIGHT_CHARS))).toBe(true);
    expect(shouldHighlight("a\n".repeat(MAX_HIGHLIGHT_LINES + 1))).toBe(false);
    expect(shouldHighlight("console.log(1)")).toBe(true);
  });

  it("highlights known languages with escaped markup and rejects unknown ones", async () => {
    const html = await highlightText("const x = 1;", "javascript");

    expect(html).toContain("const");
    expect(
      await highlightText("<script>alert(1)</script>", "xml"),
    ).not.toContain("<script>alert(1)</script>");
    expect(await highlightText("x", "not-a-language")).toBeNull();
  });
});
