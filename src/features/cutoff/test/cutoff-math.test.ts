import { describe, it, expect } from "bun:test";
import { DEFAULT_CUTOFF, periodStart, periodEnd, periodOf } from "../query/cutoff-math";
import type { CutoffConfig } from "../types";

const lastWorkday: CutoffConfig = { mode: "LAST_WORKDAY", day: 1, starts: {} };
const day30: CutoffConfig = { mode: "FIXED_DAY", day: 30, starts: {} };

describe("cut-off periods", () => {
  it("default = plain calendar months", () => {
    expect(periodOf("2026-11-15", DEFAULT_CUTOFF)).toBe("2026-11");
    expect(periodOf("2026-11-30", DEFAULT_CUTOFF)).toBe("2026-11");
    expect(periodStart("2026-11", DEFAULT_CUTOFF)).toBe("2026-11-01");
    expect(periodEnd("2026-11", DEFAULT_CUTOFF)).toBe("2026-11-30");
  });

  it("last workday: November starts on the last weekday of October (Oct 31 2026 is a Saturday)", () => {
    expect(periodStart("2026-11", lastWorkday)).toBe("2026-10-30");
    expect(periodOf("2026-10-29", lastWorkday)).toBe("2026-10");
    expect(periodOf("2026-10-30", lastWorkday)).toBe("2026-11"); // salary day opens the next period
    expect(periodOf("2026-11-15", lastWorkday)).toBe("2026-11");
  });

  it("last workday: June starts on May 29 2026 and ends the day before the next cut-off", () => {
    expect(periodStart("2026-06", lastWorkday)).toBe("2026-05-29");
    expect(periodOf("2026-05-29", lastWorkday)).toBe("2026-06");
    expect(periodEnd("2026-06", lastWorkday)).toBe("2026-06-29"); // next start = Jun 30 (Tuesday)
    expect(periodOf("2026-06-30", lastWorkday)).toBe("2026-07");
  });

  it("fixed day 30: starts on the 30th of the previous month, clamped to short months", () => {
    expect(periodStart("2026-11", day30)).toBe("2026-10-30");
    expect(periodStart("2026-03", day30)).toBe("2026-02-28"); // February has no 30th
    expect(periodOf("2026-10-30", day30)).toBe("2026-11");
    expect(periodOf("2026-10-29", day30)).toBe("2026-10");
  });

  it("last day: each month starts on the last day of the month before, however long it is", () => {
    const lastDay: CutoffConfig = { mode: "LAST_DAY", day: 1, starts: {} };
    expect(periodStart("2026-03", lastDay)).toBe("2026-02-28");
    expect(periodStart("2028-03", lastDay)).toBe("2028-02-29"); // leap year
    expect(periodStart("2026-05", lastDay)).toBe("2026-04-30");
    expect(periodStart("2026-11", lastDay)).toBe("2026-10-31");
    expect(periodEnd("2026-11", lastDay)).toBe("2026-11-29"); // the 30th opens December
    expect(periodOf("2026-10-30", lastDay)).toBe("2026-10");
    expect(periodOf("2026-10-31", lastDay)).toBe("2026-11");
    expect(periodOf("2026-12-31", lastDay)).toBe("2027-01");
  });

  it("a per-period override beats the rule (e.g. a public holiday)", () => {
    const cfg: CutoffConfig = { ...lastWorkday, starts: { "2026-06": "2026-05-28" } };
    expect(periodStart("2026-06", cfg)).toBe("2026-05-28");
    expect(periodOf("2026-05-28", cfg)).toBe("2026-06");
    expect(periodOf("2026-05-27", cfg)).toBe("2026-05");
  });

  it("year boundaries", () => {
    expect(periodStart("2027-01", lastWorkday)).toBe("2026-12-31"); // Thu
    expect(periodOf("2026-12-31", lastWorkday)).toBe("2027-01");
    expect(periodStart("2026-12", day30)).toBe("2026-11-30");
  });
});
