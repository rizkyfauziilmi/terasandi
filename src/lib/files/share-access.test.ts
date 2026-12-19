import { describe, expect, it } from "vitest";

import {
  hashSharePassword,
  shareClientIp,
  verifySharePassword,
} from "./share-access";

describe("share password hashing", () => {
  it("verifies the matching password and rejects another", async () => {
    const hash = await hashSharePassword("correct-horse-1");

    expect(hash).not.toBe("correct-horse-1");
    expect(await verifySharePassword("correct-horse-1", hash)).toBe(true);
    expect(await verifySharePassword("wrong-password", hash)).toBe(false);
  });
});

describe("share client ip", () => {
  it("uses the first forwarded address and falls back to unknown", () => {
    expect(
      shareClientIp(
        new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }),
      ),
    ).toBe("203.0.113.5");
    expect(shareClientIp(new Headers())).toBe("unknown");
  });
});
