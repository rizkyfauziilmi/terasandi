import { describe, expect, it } from "vitest";

import { hashSharePassword, verifySharePassword } from "./share-access";

describe("share password hashing", () => {
  it("verifies the matching password and rejects another", async () => {
    const hash = await hashSharePassword("correct-horse-1");

    expect(hash).not.toBe("correct-horse-1");
    expect(await verifySharePassword("correct-horse-1", hash)).toBe(true);
    expect(await verifySharePassword("wrong-password", hash)).toBe(false);
  });
});
