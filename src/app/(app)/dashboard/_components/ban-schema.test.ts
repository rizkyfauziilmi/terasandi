import { describe, expect, it } from "vitest";

import { banSchema, BAN_DURATION_VALUES } from "./ban-schema";

describe("banSchema", () => {
  it("accepts every offered duration and trims the reason", () => {
    for (const duration of BAN_DURATION_VALUES) {
      expect(banSchema.parse({ reason: "  spam  ", duration })).toEqual({
        reason: "spam",
        duration,
      });
    }
  });

  it("rejects unknown durations and long reasons", () => {
    expect(banSchema.safeParse({ reason: "", duration: "60" }).success).toBe(
      false,
    );
    expect(
      banSchema.safeParse({
        reason: "a".repeat(201),
        duration: "permanent",
      }).success,
    ).toBe(false);
  });
});
