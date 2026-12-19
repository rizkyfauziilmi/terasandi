import { describe, expect, it } from "vitest";

import { onboardingSchema } from "./onboarding-schema";

const valid = {
  email: "admin@example.com",
  username: "admin.user",
  password: "correct-horse-1",
  confirmPassword: "correct-horse-1",
};

describe("onboardingSchema", () => {
  it("accepts a valid first admin", () => {
    expect(onboardingSchema.parse(valid)).toEqual(valid);
  });

  it("rejects mismatched passwords on the confirm field", () => {
    const result = onboardingSchema.safeParse({
      ...valid,
      confirmPassword: "different-pass-1",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues[0]).toMatchObject({
        path: ["confirmPassword"],
        message: "Passwords do not match",
      });
    }
  });

  it("validates email, username characters, and password length", () => {
    const result = onboardingSchema.safeParse({
      email: "not-an-email",
      username: "a b",
      password: "short",
      confirmPassword: "short",
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.path[0])).toEqual([
        "email",
        "username",
        "password",
      ]);
    }
  });
});
