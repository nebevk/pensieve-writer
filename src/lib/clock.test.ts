import { describe, expect, it } from "vitest";
import { waitedLess } from "./clock";

describe("waitedLess", () => {
  const hour = 60 * 60 * 1000;
  const now = Date.UTC(2026, 11, 14, 9, 0);

  it("is true within the wait, and false once it has passed", () => {
    expect(waitedLess(now - 20 * 60 * 1000, hour, now)).toBe(true);
    expect(waitedLess(now - hour, hour, now)).toBe(false);
  });

  it("is false for a time the clock puts in the future, set back by a flat battery (ARCH-27)", () => {
    expect(waitedLess(now + 3 * 365 * 24 * hour, hour, now)).toBe(false);
  });

  it("is false for a time never set or that can't be read", () => {
    expect(waitedLess(-Infinity, hour, now)).toBe(false);
    expect(waitedLess(Number.NaN, hour, now)).toBe(false);
  });
});
