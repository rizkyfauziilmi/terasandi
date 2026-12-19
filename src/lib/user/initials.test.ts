import { describe, expect, it } from "vitest";

import { getInitials } from "./initials";

describe("getInitials", () => {
  it("uses up to two characters from a single word", () => {
    expect(getInitials("admin")).toBe("AD");
    expect(getInitials("a")).toBe("A");
  });

  it("uses the first letters of the first and last words", () => {
    expect(getInitials("  Ada  Lovelace  Byron ")).toBe("AB");
    expect(getInitials("Grace Hopper")).toBe("GH");
  });

  it("handles empty and non-Latin input", () => {
    expect(getInitials("   ")).toBe("?");
    expect(getInitials("Élodie Durand")).toBe("ÉD");
    expect(getInitials("李 明")).toBe("李明");
  });
});
