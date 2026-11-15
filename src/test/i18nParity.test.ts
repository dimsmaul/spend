import { describe, it, expect } from "bun:test";
import { en } from "@/i18n/translations/en";
import { id } from "@/i18n/translations/id";

function flatten(obj: Record<string, any>, prefix = ""): string[] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === "string" ? [prefix + k] : flatten(v, `${prefix}${k}.`)
  );
}

describe("i18n key parity", () => {
  it("en and id have identical keys", () => {
    const e = flatten(en).sort();
    const i = flatten(id).sort();
    expect(e.filter((k) => !i.includes(k))).toEqual([]);
    expect(i.filter((k) => !e.includes(k))).toEqual([]);
  });
});
