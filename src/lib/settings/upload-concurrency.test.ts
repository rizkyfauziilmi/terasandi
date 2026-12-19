import { describe, expect, it } from "vitest";

import {
  clampUploadConcurrency,
  DEFAULT_UPLOAD_CONCURRENCY,
} from "./upload-concurrency";

describe("clampUploadConcurrency", () => {
  it("keeps values inside the supported range", () => {
    expect(clampUploadConcurrency(0)).toBe(1);
    expect(clampUploadConcurrency(3.9)).toBe(3);
    expect(clampUploadConcurrency(99)).toBe(16);
  });

  it("uses the default for values that are not finite", () => {
    expect(clampUploadConcurrency(Number.NaN)).toBe(DEFAULT_UPLOAD_CONCURRENCY);
    expect(clampUploadConcurrency(Number.POSITIVE_INFINITY)).toBe(
      DEFAULT_UPLOAD_CONCURRENCY,
    );
  });
});
