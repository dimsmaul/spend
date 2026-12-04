import { describe, expect, it } from "bun:test";
import { countActive, matchesQuery, readUrlFilters, writeUrlFilters } from "@/hooks/use-url-filters";

const DEFAULTS = { q: "", status: "ALL", wallet: [] as string[] };

describe("URL list filters", () => {
  it("round-trips values, leaves defaults out and keeps the page's other params", () => {
    const base = new URLSearchParams("view=calendar&action=add");
    const values = { q: "gaji", status: "paused", wallet: ["w1", "w2"] };
    const written = writeUrlFilters(base, values, DEFAULTS);
    expect(written.get("view")).toBe("calendar");
    expect(written.get("action")).toBe("add");
    expect(readUrlFilters(written, DEFAULTS)).toEqual(values);
    expect(countActive(values, DEFAULTS)).toBe(3);

    const cleared = writeUrlFilters(written, DEFAULTS, DEFAULTS);
    expect(cleared.toString()).toBe("view=calendar&action=add");
    expect(countActive(readUrlFilters(cleared, DEFAULTS), DEFAULTS)).toBe(0);
  });

  it("matches a query case-insensitively against any text, and an empty query matches all", () => {
    expect(matchesQuery("  BCA ", "Tabungan bca", null)).toBe(true);
    expect(matchesQuery("ovo", "Tabungan", undefined)).toBe(false);
    expect(matchesQuery("", "anything")).toBe(true);
  });
});
