import { describe, expect, it } from "vitest";

import { loginSchema } from "./login-schema";

describe("loginSchema", () => {
  it("trims the identifier and keeps the password as entered", () => {
    expect(
      loginSchema.parse({ identifier: "  admin  ", password: " secret " }),
    ).toEqual({ identifier: "admin", password: " secret " });
  });

  it("requires both fields", () => {
    const result = loginSchema.safeParse({ identifier: " ", password: "" });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues.map((issue) => issue.message)).toEqual([
        "Enter your email or username",
        "Enter your password",
      ]);
    }
  });
});
