import { describe, expect, it } from "vitest";

import {
  appSettingsSchema,
  updateAppSettingsSchema,
} from "./app-settings-schema";

describe("appSettingsSchema", () => {
  it("accepts numeric GB strings within the limits", () => {
    expect(
      appSettingsSchema.parse({
        maxUploadSizeGb: "1",
        storageCapacityGb: "0",
        defaultUserQuotaGb: "10",
      }),
    ).toEqual({
      maxUploadSizeGb: "1",
      storageCapacityGb: "0",
      defaultUserQuotaGb: "10",
    });
  });

  it("rejects invalid upload sizes and non-numeric values", () => {
    const result = appSettingsSchema.safeParse({
      maxUploadSizeGb: "0",
      storageCapacityGb: "abc",
      defaultUserQuotaGb: "1",
    });

    expect(result.success).toBe(false);
  });
});

describe("updateAppSettingsSchema", () => {
  it("enforces finite bounds on all three values", () => {
    expect(
      updateAppSettingsSchema.safeParse({
        maxUploadSizeGb: 1025,
        storageCapacityGb: 0,
        defaultUserQuotaGb: 10,
      }).success,
    ).toBe(false);
    expect(
      updateAppSettingsSchema.safeParse({
        maxUploadSizeGb: Number.POSITIVE_INFINITY,
        storageCapacityGb: 0,
        defaultUserQuotaGb: 10,
      }).success,
    ).toBe(false);
  });
});
