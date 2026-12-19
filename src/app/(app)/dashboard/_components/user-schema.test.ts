import { describe, expect, it } from "vitest";

import { createUserSchema, resetPasswordSchema } from "./user-schema";

describe("createUserSchema", () => {
  it("accepts valid account details", () => {
    expect(
      createUserSchema.parse({
        username: " new.user ",
        email: "new@example.com",
        password: "correct-horse-1",
      }),
    ).toEqual({
      username: "new.user",
      email: "new@example.com",
      password: "correct-horse-1",
    });
  });

  it("rejects invalid fields", () => {
    const result = createUserSchema.safeParse({
      username: "no spaces",
      email: "bad",
      password: "short",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual([
        "username",
        "email",
        "password",
      ]);
    }
  });
});

describe("resetPasswordSchema", () => {
  it("requires matching passwords of sufficient length", () => {
    expect(
      resetPasswordSchema.safeParse({
        newPassword: "correct-horse-1",
        confirmPassword: "correct-horse-1",
      }).success,
    ).toBe(true);

    const mismatch = resetPasswordSchema.safeParse({
      newPassword: "correct-horse-1",
      confirmPassword: "different-pass-1",
    });

    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.issues[0]?.path).toEqual(["confirmPassword"]);
    }
  });
});
