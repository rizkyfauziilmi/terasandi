import { describe, expect, it } from "vitest";

import { isUserBanned } from "./user-types";

describe("isUserBanned", () => {
  it("returns false for unbanned users", () => {
    expect(isUserBanned({ banned: false })).toBe(false);
    expect(isUserBanned({})).toBe(false);
  });

  it("treats a missing expiry as permanent and a past expiry as inactive", () => {
    expect(isUserBanned({ banned: true })).toBe(true);
    expect(
      isUserBanned({
        banned: true,
        banExpires: new Date(Date.now() - 60_000).toISOString(),
      }),
    ).toBe(false);
    expect(
      isUserBanned({
        banned: true,
        banExpires: new Date(Date.now() + 60_000).toISOString(),
      }),
    ).toBe(true);
  });
});
