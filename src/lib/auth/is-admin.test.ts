import { describe, expect, it } from "vitest";

import { isAdmin } from "./is-admin";

describe("isAdmin", () => {
  it("accepts the admin role in a comma-separated list", () => {
    expect(isAdmin("admin")).toBe(true);
    expect(isAdmin("user,admin")).toBe(true);
    expect(isAdmin("admin,user")).toBe(true);
  });

  it("rejects missing and lookalike roles", () => {
    expect(isAdmin(null)).toBe(false);
    expect(isAdmin(undefined)).toBe(false);
    expect(isAdmin("user")).toBe(false);
    expect(isAdmin("administrator")).toBe(false);
  });
});
