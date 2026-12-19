import { describe, expect, it } from "vitest";

import { profileSchema } from "./profile-schema";

describe("profileSchema", () => {
  it("trims a valid username", () => {
    expect(profileSchema.parse({ username: "  user.name  " })).toEqual({
      username: "user.name",
    });
  });

  it("enforces length and allowed characters", () => {
    expect(profileSchema.safeParse({ username: "ab" }).success).toBe(false);
    expect(profileSchema.safeParse({ username: "bad name" }).success).toBe(
      false,
    );
    expect(profileSchema.safeParse({ username: "a".repeat(31) }).success).toBe(
      false,
    );
  });
});
