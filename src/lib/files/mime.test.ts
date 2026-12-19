import { describe, expect, it } from "vitest";

import { extensionForMimeType, mimeTypeForExtension } from "./mime";

describe("mime helpers", () => {
  it("maps known extensions and MIME types", () => {
    expect(mimeTypeForExtension("png")).toBe("image/png");
    expect(mimeTypeForExtension("md")).toBe("text/markdown");
    expect(extensionForMimeType("image/jpeg")).toBe("jpg");
  });

  it("falls back when the type is unknown", () => {
    expect(mimeTypeForExtension("unknown-ext")).toBe(
      "application/octet-stream",
    );
    expect(extensionForMimeType("application/x-nope")).toBeNull();
  });
});
