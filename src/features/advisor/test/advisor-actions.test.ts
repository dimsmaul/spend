import { describe, expect, it } from "bun:test";
import { resolveWallet, splitReply } from "../domain/actions";
import type { Wallet } from "@/types";

const wallet = (id: string, name: string) => ({ id, name, type: "BANK", balance: 0, currency: "IDR" }) as Wallet;

describe("advisor proposals", () => {
  it("reads an import block and keeps the text around it", () => {
    const out = splitReply(`I will add 2 rows.\n<import wallet="BCA">\n2026-11-02 | EXPENSE | 50000 | Makan | Nasi | goreng\n2026-11-03 | INCOME | 1000000 | Gaji |\n</import>`);
    expect(out.error).toBeNull();
    expect(out.text).toBe("I will add 2 rows.");
    expect(out.proposal).toEqual({
      kind: "import",
      wallet: "BCA",
      rows: [
        { date: "2026-11-02", type: "EXPENSE", amount: 50000, category: "Makan", description: "Nasi | goreng" },
        { date: "2026-11-03", type: "INCOME", amount: 1000000, category: "Gaji", description: "Gaji" },
      ],
    });
  });

  it("refuses a cut-off list instead of importing part of it", () => {
    const out = splitReply(`Adding.\n<import wallet="BCA">\n2026-11-02 | EXPENSE | 50000 | Makan | x\n2026-11-0`);
    expect(out).toEqual({ text: "Adding.", proposal: null, error: "advisor.action.truncated" });
  });

  it("refuses the whole list when one row is bad", () => {
    for (const row of [
      "2026-11-02 | EXPENSE | 50.000 | Makan | x",
      "2026-11-02 | EXPENSE | -5 | Makan | x",
      "2026-02-30 | EXPENSE | 5 | Makan | x",
      "2026-11-02 | TRANSFER | 5 | Makan | x",
      "2026-11-02 | EXPENSE | 5 |  | x",
    ]) {
      const out = splitReply(`<import wallet="BCA">\n2026-11-01 | EXPENSE | 5 | Makan | ok\n${row}\n</import>`);
      expect(out.proposal).toBeNull();
      expect(out.error).toBe("advisor.action.invalid");
    }
  });

  it("reads a move block and refuses moving a wallet into itself", () => {
    expect(splitReply(`Moving.\n<move from="Old" to="New"></move>`).proposal).toEqual({ kind: "move", from: "Old", to: "New" });
    expect(splitReply(`<move from="Old" to="old"/>`).error).toBe("advisor.action.invalid");
  });

  it("accepts single quotes and a code fence around the block", () => {
    const out = splitReply("Adding.\n```xml\n<import wallet='BCA'>\n2026-11-02 | EXPENSE | 5 | Makan | x\n</import>\n```");
    expect(out.text).toBe("Adding.");
    expect(out.proposal?.kind).toBe("import");
    expect(splitReply("```\n<move from='A' to='B'/>\n```").proposal).toEqual({ kind: "move", from: "A", to: "B" });
  });

  it("leaves a normal answer alone", () => {
    expect(splitReply("Spend less on coffee.")).toEqual({ text: "Spend less on coffee.", proposal: null, error: null });
  });

  it("matches exactly one wallet by name", () => {
    const list = [wallet("1", "BCA"), wallet("2", "Cash"), wallet("3", "cash ")];
    expect(resolveWallet(" bca ", list)?.id).toBe("1");
    expect(resolveWallet("Cash", list)).toBeNull();
    expect(resolveWallet("Mandiri", list)).toBeNull();
  });
});
