import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";

import { isShareViewLimited } from "@/lib/files/share-access";

describe("share page limits", () => {
  it("blocks a client after 60 page views in a minute", async () => {
    const ip = `192.0.2.${Math.floor(Math.random() * 250)}-${randomUUID()}`;
    const requestHeaders = new Headers({
      "x-forwarded-for": `${ip}, 10.0.0.1`,
    });

    for (let i = 0; i < 60; i += 1) {
      expect(await isShareViewLimited(requestHeaders)).toBe(false);
    }

    expect(await isShareViewLimited(requestHeaders)).toBe(true);
  });
});
