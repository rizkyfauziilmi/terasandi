import { describe, expect, it } from "vitest";

import { unlockSchema } from "./unlock-form-schema";

describe("unlockSchema", () => {
  it("requires a non-empty password", () => {
    expect(unlockSchema.safeParse({ password: "secret-1" }).success).toBe(true);
    expect(unlockSchema.safeParse({ password: "" }).success).toBe(false);
  });
});
