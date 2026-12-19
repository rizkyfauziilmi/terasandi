import { describe, expect, it } from "vitest";

import { sanitizeFileName } from "./sanitize";

describe("sanitizeFileName", () => {
  it("replaces path separators and reserved characters", () => {
    expect(sanitizeFileName("a/b")).toBe("a-b");
    expect(sanitizeFileName("report:final?.pdf")).toBe("report-final-.pdf");
  });

  it("falls back to untitled for an empty name", () => {
    expect(sanitizeFileName("")).toBe("untitled");
  });

  it("caps the length at 255 characters", () => {
    expect(sanitizeFileName("x".repeat(300))).toHaveLength(255);
  });
});
