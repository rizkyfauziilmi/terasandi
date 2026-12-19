import { describe, expect, it } from "vitest";

import {
  MAX_UPLOAD_CONCURRENCY,
  MIN_UPLOAD_CONCURRENCY,
} from "@/lib/settings/upload-concurrency";

import {
  updateUploadSettingsSchema,
  uploadSettingsSchema,
} from "./upload-settings-schema";

describe("uploadSettingsSchema", () => {
  it("accepts whole numbers within the concurrency range", () => {
    expect(
      uploadSettingsSchema.safeParse({
        concurrency: String(MIN_UPLOAD_CONCURRENCY),
      }).success,
    ).toBe(true);
    expect(
      uploadSettingsSchema.safeParse({
        concurrency: String(MAX_UPLOAD_CONCURRENCY),
      }).success,
    ).toBe(true);
  });

  it("rejects fractions, decimals, and out-of-range values", () => {
    for (const concurrency of [
      "1.5",
      "0",
      String(MAX_UPLOAD_CONCURRENCY + 1),
      "abc",
    ]) {
      expect(uploadSettingsSchema.safeParse({ concurrency }).success).toBe(
        false,
      );
    }
  });
});

describe("updateUploadSettingsSchema", () => {
  it("rejects out-of-range counts", () => {
    expect(
      updateUploadSettingsSchema.safeParse({ concurrency: 0 }).success,
    ).toBe(false);
    expect(
      updateUploadSettingsSchema.safeParse({
        concurrency: MAX_UPLOAD_CONCURRENCY + 1,
      }).success,
    ).toBe(false);
    expect(
      updateUploadSettingsSchema.safeParse({ concurrency: 1.5 }).success,
    ).toBe(false);
  });
});
