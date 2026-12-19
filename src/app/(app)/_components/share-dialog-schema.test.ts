import { describe, expect, it } from "vitest";

import { SHARE_PASSWORD_MAX, SHARE_PASSWORD_MIN } from "@/lib/files/record";

import { sharePasswordSchema } from "./share-dialog-schema";

describe("sharePasswordSchema", () => {
  it("accepts passwords at both bounds", () => {
    expect(
      sharePasswordSchema.safeParse({
        password: "a".repeat(SHARE_PASSWORD_MIN),
      }).success,
    ).toBe(true);
    expect(
      sharePasswordSchema.safeParse({
        password: "a".repeat(SHARE_PASSWORD_MAX),
      }).success,
    ).toBe(true);
  });

  it("rejects passwords outside the bounds", () => {
    expect(
      sharePasswordSchema.safeParse({
        password: "a".repeat(SHARE_PASSWORD_MIN - 1),
      }).success,
    ).toBe(false);
    expect(
      sharePasswordSchema.safeParse({
        password: "a".repeat(SHARE_PASSWORD_MAX + 1),
      }).success,
    ).toBe(false);
  });
});
