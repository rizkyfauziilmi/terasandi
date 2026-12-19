import { describe, expect, it } from "vitest";

import { BYTES_PER_GB } from "./record";
import { GB_INPUT_PATTERN, parseGbInput, toGbString } from "./gb-input";

describe("GB input", () => {
  it("accepts whole and fractional values with either separator", () => {
    expect(GB_INPUT_PATTERN.test("10")).toBe(true);
    expect(GB_INPUT_PATTERN.test("0.5")).toBe(true);
    expect(GB_INPUT_PATTERN.test("0,5")).toBe(true);
    expect(GB_INPUT_PATTERN.test("-1")).toBe(false);
    expect(GB_INPUT_PATTERN.test("1.")).toBe(false);
  });

  it("parses and formats values around one GB", () => {
    expect(parseGbInput(" 0,5 ")).toBe(0.5);
    expect(toGbString(BYTES_PER_GB)).toBe("1");
    expect(toGbString(BYTES_PER_GB / 2)).toBe("0.5");
  });
});
