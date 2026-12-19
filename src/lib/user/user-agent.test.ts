import { describe, expect, it } from "vitest";

import { parseUserAgent } from "./user-agent";

const chromeWindows =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const safariIPhone =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const safariIPad =
  "Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const chromeAndroidTablet =
  "Mozilla/5.0 (Linux; Android 14; Pixel Tablet) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

describe("parseUserAgent", () => {
  it("labels desktop browsers", () => {
    expect(parseUserAgent(chromeWindows)).toEqual({
      browser: "Chrome",
      os: "Windows",
      device: "desktop",
      label: "Chrome on Windows",
    });
  });

  it("separates phones from tablets", () => {
    expect(parseUserAgent(safariIPhone)).toMatchObject({
      browser: "Safari",
      os: "iOS",
      device: "mobile",
    });
    expect(parseUserAgent(safariIPad)).toMatchObject({
      os: "iOS",
      device: "tablet",
    });
    expect(parseUserAgent(chromeAndroidTablet)).toMatchObject({
      browser: "Chrome",
      os: "Android",
      device: "tablet",
    });
  });

  it("falls back for a missing user agent", () => {
    expect(parseUserAgent(null)).toEqual({
      browser: "Unknown browser",
      os: "Unknown OS",
      device: "desktop",
      label: "Unknown device",
    });
    expect(parseUserAgent("   ").label).toBe("Unknown device");
  });
});
