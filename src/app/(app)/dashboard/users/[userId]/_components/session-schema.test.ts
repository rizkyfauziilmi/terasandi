import { describe, expect, it } from "vitest";

import { revokeAllSessionsSchema, revokeSessionSchema } from "./session-schema";

describe("session schemas", () => {
  it("requires user and session ids for a single revoke", () => {
    expect(
      revokeSessionSchema.safeParse({ userId: "u", sessionId: "s" }).success,
    ).toBe(true);
    expect(
      revokeSessionSchema.safeParse({ userId: "u", sessionId: "" }).success,
    ).toBe(false);
  });

  it("requires a user id for revoking all sessions", () => {
    expect(revokeAllSessionsSchema.safeParse({ userId: "u" }).success).toBe(
      true,
    );
    expect(revokeAllSessionsSchema.safeParse({ userId: "" }).success).toBe(
      false,
    );
  });
});
