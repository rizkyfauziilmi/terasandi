import { describe, expect, it } from "vitest";

import { MAX_STORAGE_QUOTA_GB } from "@/lib/files/record";

import { quotaSchema, updateQuotaSchema } from "./quota-schema";

describe("quotaSchema", () => {
  it("accepts decimal comma input within the maximum", () => {
    expect(quotaSchema.parse({ quotaGb: " 0,5 " })).toEqual({
      quotaGb: "0,5",
    });
    expect(
      quotaSchema.safeParse({ quotaGb: String(MAX_STORAGE_QUOTA_GB) }).success,
    ).toBe(true);
  });

  it("rejects empty, negative, and over-limit values", () => {
    for (const quotaGb of ["", "-1", String(MAX_STORAGE_QUOTA_GB + 1), "x"]) {
      expect(quotaSchema.safeParse({ quotaGb }).success).toBe(false);
    }
  });
});

describe("updateQuotaSchema", () => {
  it("requires a user id and a bounded number", () => {
    expect(
      updateQuotaSchema.safeParse({ userId: "", quotaGb: 1 }).success,
    ).toBe(false);
    expect(
      updateQuotaSchema.safeParse({
        userId: "u",
        quotaGb: MAX_STORAGE_QUOTA_GB + 1,
      }).success,
    ).toBe(false);
    expect(
      updateQuotaSchema.safeParse({ userId: "u", quotaGb: 0 }).success,
    ).toBe(true);
  });
});
