import { describe, expect, it } from "vitest";
import { celebrationOn } from "./celebrations";

const at = (year: number, month: number, day: number, hour = 12, minute = 0) => new Date(year, month - 1, day, hour, minute).getTime();
// A made-up date: hers is only in the settings on her computer.
const BIRTHDAY = "7-3";

describe("Eva's own days on Home", () => {
  it("wishes her a happy name day and a happy birthday, every year, in both languages", () => {
    for (const year of [2026, 2027, 2028, 2040]) {
      expect(celebrationOn(at(year, 12, 24), BIRTHDAY)?.sl.wish).toBe("Vse najboljše za god!");
      expect(celebrationOn(at(year, 12, 24), BIRTHDAY)?.en.wish).toBe("Happy name day!");
      expect(celebrationOn(at(year, 7, 3), BIRTHDAY)?.sl.wish).toBe("Vse najboljše za rojstni dan!");
      expect(celebrationOn(at(year, 7, 3), BIRTHDAY)?.en.wish).toBe("Happy birthday!");
    }
  });

  it("lasts the whole day by the computer's calendar, and no longer", () => {
    expect(celebrationOn(at(2026, 12, 24, 0, 0), BIRTHDAY)).not.toBeNull();
    expect(celebrationOn(at(2026, 12, 24, 23, 59), BIRTHDAY)).not.toBeNull();
    expect(celebrationOn(at(2026, 12, 23, 23, 59), BIRTHDAY)).toBeNull();
    expect(celebrationOn(at(2026, 12, 25, 0, 0), BIRTHDAY)).toBeNull();
    expect(celebrationOn(at(2027, 7, 2, 23, 59), BIRTHDAY)).toBeNull();
    expect(celebrationOn(at(2027, 7, 4, 0, 0), BIRTHDAY)).toBeNull();
  });

  it("with no birthday in the settings, has the name day alone", () => {
    expect(celebrationOn(at(2026, 12, 24), "")).not.toBeNull();
    for (let day = 1; day <= 366; day += 1) {
      const date = new Date(2028, 0, day, 12);
      if (date.getMonth() !== 11 || date.getDate() !== 24) expect(celebrationOn(date.getTime(), "")).toBeNull();
    }
  });

  it("is Pensieve's alone", () => {
    expect(celebrationOn(at(2026, 12, 24), BIRTHDAY, "hushed")).toBeNull();
    expect(celebrationOn(at(2027, 7, 3), BIRTHDAY, "hushed")).toBeNull();
  });
});
