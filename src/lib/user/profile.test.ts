import { describe, expect, it } from "vitest";

import { parseUser } from "./profile";

describe("parseUser", () => {
  it("fills defaults for a missing user", () => {
    expect(parseUser(null)).toEqual({
      id: null,
      name: "Account",
      displayUsername: null,
      email: "",
      image: null,
      role: null,
      initials: "AC",
      isAdmin: false,
      isAuthenticated: false,
    });
  });

  it("derives display name, initials, and admin state", () => {
    expect(
      parseUser({
        id: "user-1",
        name: "Ada Lovelace",
        username: "ada",
        displayUsername: "Ada L",
        email: "ada@example.com",
        image: "/api/avatars/user-1/webp",
        role: "user,admin",
      }),
    ).toEqual({
      id: "user-1",
      name: "Ada Lovelace",
      displayUsername: "Ada L",
      email: "ada@example.com",
      image: "/api/avatars/user-1/webp",
      role: "user,admin",
      initials: "AL",
      isAdmin: true,
      isAuthenticated: true,
    });
  });

  it("falls back to username when displayUsername is absent", () => {
    const parsed = parseUser({
      id: "user-1",
      name: "  ",
      username: "ada",
      email: "ada@example.com",
    });

    expect(parsed.name).toBe("Account");
    expect(parsed.displayUsername).toBe("ada");
    expect(parsed.initials).toBe("AC");
    expect(parsed.isAdmin).toBe(false);
  });
});
