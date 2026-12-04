// The advisor's newer changes: transfers, conversions, schedules, category rules and bulk edits.
// Synthetic data only.
import { afterEach, describe, expect, it, mock, spyOn } from "bun:test";
import type { CategoryRule } from "@/features/categories/rules";
import * as categoriesApi from "@/features/categories/query/categories";
import * as rulesApi from "@/features/categories/query/rules";
import * as recurringApi from "@/features/recurring/query/recurring";
import { todayLocal } from "@/features/recurring/query/recurring";
import type { RecurringRule } from "@/features/recurring/types";
import * as txApi from "@/features/transactions/query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import type { Transaction, Wallet } from "@/types";
import { splitReply, waitsForConfirm, type Change } from "../domain/actions";
import { toEngine } from "../domain/bulk";
import { buildContext, type RefMap } from "../domain/context";
import { describeChange } from "../domain/receipt";
import { ChangeError, runChanges } from "../query/apply-changes";
import { PartialApplyError } from "../query/apply-proposal";

afterEach(() => mock.restore());

const block = (...lines: string[]) => `Ok.\n<changes>\n${lines.join("\n")}\n</changes>`;
const changesOf = (reply: string) => {
  const out = splitReply(reply);
  return out.proposal?.kind === "changes" ? out.proposal.changes : out.error;
};

describe("parsing the new lines", () => {
  it("reads transfers, conversions, schedules and rules", () => {
    const changes = changesOf(
      block(
        `{"op":"add","kind":"transfer","date":"2026-12-01","from":"Alpha","to":"Beta","amount":100,"fee":2.5,"toAmount":6.25}`,
        `{"op":"convert","ref":"t1a2b3","to":"TRANSFER","wallet":"Beta","fee":0}`,
        `{"op":"convert","ref":"t1a2b3","to":"INCOME"}`,
        `{"op":"recur","ref":"t1a2b3"}`,
        `{"op":"pause","ref":"r1a2b3"}`,
        `{"op":"resume","kind":"recurring","ref":"r1a2b3"}`,
        `{"op":"add","kind":"recurring","name":"Rent","type":"TRANSFER","amount":50,"interval":"MONTHLY","next":"2027-01-01","category":"Home","wallet":"Alpha","toWallet":"Beta"}`,
        `{"op":"add","kind":"rule","category":"Transport","pattern":"RIDE|CAB"}`,
        `{"op":"edit","ref":"k1a2b3","pattern":"/ride/"}`,
      ),
    );
    expect(changes).toEqual([
      { op: "add", kind: "transfer", date: "2026-12-01", from: "Alpha", to: "Beta", amount: 100, fee: 2.5, toAmount: 6.25, description: "Transfer" },
      { op: "convert", kind: "transaction", ref: "t1a2b3", to: "TRANSFER", wallet: "Beta", fee: 0 },
      { op: "convert", kind: "transaction", ref: "t1a2b3", to: "INCOME" },
      { op: "recur", kind: "transaction", ref: "t1a2b3", interval: "MONTHLY" },
      { op: "pause", kind: "recurring", ref: "r1a2b3" },
      { op: "resume", kind: "recurring", ref: "r1a2b3" },
      {
        op: "add",
        kind: "recurring",
        name: "Rent",
        type: "TRANSFER",
        amount: 50,
        interval: "MONTHLY",
        next: "2027-01-01",
        category: "Home",
        wallet: "Alpha",
        toWallet: "Beta",
      },
      { op: "add", kind: "rule", category: "Transport", pattern: "RIDE|CAB" },
      { op: "edit", kind: "rule", ref: "k1a2b3", fields: { pattern: "/ride/" } },
    ]);
  });

  it("refuses the whole block for a wrong new line", () => {
    for (const bad of [
      `{"op":"add","kind":"transfer","date":"2026-12-01","from":"Alpha","to":"alpha","amount":1}`, // one wallet
      `{"op":"add","kind":"recurring","name":"x","type":"TRANSFER","amount":1,"interval":"MONTHLY","next":"2027-01-01","category":"c","wallet":"A"}`, // no destination
      `{"op":"add","kind":"recurring","name":"x","type":"EXPENSE","amount":1,"interval":"MONTHLY","next":"2027-01-01","category":"c","wallet":"A","fee":1}`,
      `{"op":"add","kind":"recurring","name":"x","type":"EXPENSE","amount":1,"interval":"DAILY","next":"2027-01-01","category":"c","wallet":"A"}`,
      `{"op":"convert","ref":"t1a2b3","to":"TRANSFER"}`, // no other wallet
      `{"op":"convert","ref":"t1a2b3","to":"INCOME","wallet":"B"}`,
      `{"op":"convert","ref":"t1a2b3","to":"TRANSFER","wallet":"B","toAmount":5}`, // one amount only
      `{"op":"convert","ref":"w1a2b3","to":"INCOME"}`,
      `{"op":"pause","ref":"t1a2b3"}`,
      `{"op":"pause","ref":"r1a2b3","now":true}`,
      `{"op":"edit","ref":"r1a2b3","amount":5}`, // schedules are not edited
      `{"op":"delete","ref":"k1a2b3"}`,
      `{"op":"edit","ref":"w1a2b3","currency":"USD"}`, // a wallet keeps its currency
      `{"op":"add","kind":"rule","category":"c","pattern":""}`,
    ]) {
      expect(changesOf(block(`{"op":"delete","ref":"b1a2b3"}`, bad))).toBe("advisor.action.invalid");
    }
  });

  it("makes everything new wait for Confirm, plain adds and edits still run at once", () => {
    const now: Change = { op: "edit", kind: "transaction", ref: "t1a2b3", fields: { amount: 1 } };
    const later: Change[] = [
      { op: "add", kind: "transfer", date: "2026-12-01", from: "A", to: "B", amount: 1, description: "x" },
      { op: "add", kind: "rule", category: "c", pattern: "p" },
      { op: "edit", kind: "rule", ref: "k1a2b3", fields: { pattern: "p" } },
      { op: "convert", kind: "transaction", ref: "t1a2b3", to: "EXPENSE" },
      { op: "recur", kind: "transaction", ref: "t1a2b3", interval: "WEEKLY" },
      { op: "pause", kind: "recurring", ref: "r1a2b3" },
    ];
    expect(waitsForConfirm(now)).toBe(false);
    for (const change of later) expect(waitsForConfirm(change)).toBe(true);
  });
});

describe("parsing a bulk block", () => {
  const bulk = (json: string) => splitReply(`Re-tagging.\n<bulk>\n${json}\n</bulk>`);

  it("reads a filter and what to set", () => {
    expect(bulk(`{"filter":{"from":"2026-11-01","to":"2026-11-30","q":"RIDE"},"set":{"category":"Transport"}}`)).toEqual({
      text: "Re-tagging.",
      error: null,
      proposal: { kind: "bulk", bulk: { filter: { from: "2026-11-01", to: "2026-11-30", q: "RIDE" }, set: { category: "Transport" } } },
    });
    expect(bulk(`{"filter":{"from":"2026-11-01"},"set":{"rules":true}}`).proposal).toEqual({
      kind: "bulk",
      bulk: { filter: { from: "2026-11-01" }, set: { rules: true } },
    });
    expect(bulk(`{"filter":{"wallets":["Alpha"]},"set":{"transfer":"Beta","fee":2500}}`).proposal).toEqual({
      kind: "bulk",
      bulk: { filter: { wallets: ["Alpha"] }, set: { transfer: "Beta", fee: 2500 } },
    });
  });

  it("turns rows into transfers only on its own, and takes a fee only with it", () => {
    for (const bad of [
      `{"filter":{"q":"x"},"set":{"transfer":"Beta","category":"T"}}`,
      `{"filter":{"q":"x"},"set":{"transfer":"Beta","rules":true}}`,
      `{"filter":{"q":"x"},"set":{"category":"T","fee":5}}`,
      `{"filter":{"q":"x"},"set":{"transfer":"Beta","fee":-1}}`,
      `{"filter":{"q":"x"},"set":{"transfer":""}}`,
    ]) {
      expect(bulk(bad).error).toBe("advisor.action.invalid");
    }
  });

  it("refuses an empty filter, an empty set and anything unknown", () => {
    for (const bad of [
      `{"filter":{},"set":{"category":"T"}}`, // would select every transaction
      `{"filter":{"q":"x"},"set":{}}`,
      `{"filter":{"q":"x"},"set":{"category":"T","rules":true}}`,
      `{"filter":{"q":"x"},"set":{"rules":false}}`,
      `{"filter":{"q":"x"},"set":{"amount":5}}`,
      `{"filter":{"colour":"red"},"set":{"category":"T"}}`,
      `{"filter":{"from":"2026-12-01","to":"2026-11-01"},"set":{"category":"T"}}`,
      `{"filter":{"q":"x"},"set":{"category":"T"},"also":1}`,
      `not json`,
    ]) {
      expect(bulk(bad).error).toBe("advisor.action.invalid");
    }
    expect(splitReply(`Ok.\n<bulk>\n{"filter":`).error).toBe("advisor.action.truncated");
    expect(splitReply(`<bulk>{"filter":{"q":"x"},"set":{"category":"T"}}</bulk>\n<changes>\n{"op":"delete","ref":"b1a2b3"}\n</changes>`).error).toBe(
      "advisor.action.invalid",
    );
  });

  it("turns names into the engine's ids and explicit dates", () => {
    const wallets = [wallet("w-a", "Alpha"), wallet("w-b", "Beta")];
    expect(toEngine({ filter: { wallets: ["alpha"], to: "2026-11-30", min: 0 }, set: { wallet: "Beta" } }, wallets)).toEqual({
      ok: true,
      selector: { filter: { wallets: ["w-a"], min: 0 }, range: { from: null, to: "2026-11-30" } },
      patch: { kind: "set", wallet_id: "w-b" },
    });
    expect(toEngine({ filter: { categories: ["Food"] }, set: { rules: true } }, wallets)).toMatchObject({ patch: { kind: "applyRules" } });
    expect(toEngine({ filter: { wallets: ["Alpha"] }, set: { transfer: "beta", fee: 5 } }, wallets)).toMatchObject({
      patch: { kind: "toTransfer", wallet_id: "w-b", admin_fee: 5 },
    });
    expect(toEngine({ filter: { wallets: ["Alpha"] }, set: { transfer: "Beta" } }, wallets)).toMatchObject({
      patch: { kind: "toTransfer", wallet_id: "w-b" },
    });
    expect(toEngine({ filter: { q: "x" }, set: { transfer: "Gamma" } }, wallets)).toMatchObject({ ok: false, params: { name: "Gamma" } });
    expect(toEngine({ filter: { wallets: ["Gamma"] }, set: { category: "T" } }, wallets)).toEqual({
      ok: false,
      error: "advisor.action.unknownWallet",
      params: { name: "Gamma" },
    });
  });
});

const wallet = (id: string, name: string, currency = "IDR", balance = 0) => ({ id, name, type: "BANK", balance, currency }) as Wallet;
const tx = (over: Partial<Transaction>): Transaction => ({
  id: "tx-1",
  type: "EXPENSE",
  amount: 100,
  category: "Food",
  description: "Lunch",
  date: "2026-12-02",
  wallet_id: "w-a",
  currency: "IDR",
  ...over,
});
const period = { label: "2026-12", start: "2026-12-01", end: "2026-12-31" };

describe("context", () => {
  it("shows currencies, base amounts, both sides of a transfer, schedules and rules with refs", () => {
    const wallets = [wallet("w-a", "Alpha"), wallet("w-u", "Dollars", "USD", 40)];
    const recurring: RecurringRule[] = [
      { id: "r-1", name: "Gym", amount: 30, type: "EXPENSE", interval: "MONTHLY", next_due_date: "2027-01-05", category: "Health", is_paused: true, wallet_id: "w-a" },
      { id: "r-2", name: "Save", amount: 5, type: "TRANSFER", interval: "WEEKLY", next_due_date: "2026-12-10", category: "Transfer", is_paused: false, wallet_id: "w-a", to_wallet_id: "w-u", admin_fee: 1 },
    ];
    const rules: CategoryRule[] = [
      { id: "k-2", categoryId: "c2", category: "Food", pattern: "/cafe/", position: 2 },
      { id: "k-1", categoryId: "c1", category: "Transport", pattern: "RIDE|CAB", position: 1 },
    ];
    const refs: RefMap = new Map();
    const text = buildContext(
      ["transactions", "wallets", "recurring", "rules"],
      {
        wallets,
        recurring,
        rules,
        transactions: [
          tx({ id: "tx-usd", wallet_id: "w-u", amount: 2.5, currency: "USD", base_amount: 40000 }),
          tx({ id: "tx-tr", type: "TRANSFER", wallet_id: "w-a", to_wallet_id: "w-u", amount: 16000, to_amount: 1, admin_fee: 500, description: "Top up" }),
        ],
      },
      period,
      "2026-12-05",
      refs,
    );
    expect(text).toContain("2.5 USD (= 40000 IDR)");
    expect(text).toContain("16000 -> 1 USD received + fee 500");
    expect(text).toContain("| Alpha -> Dollars");
    expect(text).toMatch(/w[0-9a-z]+ \| Dollars \| BANK \| USD \| 40/);
    // A paused schedule is listed, so it can be resumed.
    expect(text).toMatch(/r[0-9a-z]+ \| Gym \| paused \| EXPENSE/);
    expect(text).toContain("5 + fee 1 | WEEKLY | 2026-12-10 | Transfer | Alpha -> Dollars");
    // Rules in priority order, each pattern exactly as written ("|" included).
    expect(text).toMatch(/k[0-9a-z]+ \| Transport \| RIDE\|CAB$/m);
    expect(text.indexOf("RIDE|CAB")).toBeGreaterThan(-1);
    expect(text.indexOf("RIDE|CAB")).toBeLessThan(text.indexOf("/cafe/"));
    const kinds = [...refs].map(([ref, entry]) => `${ref[0]}:${entry.kind}:${entry.record.id}`).sort();
    expect(kinds).toEqual([
      "k:rule:k-1",
      "k:rule:k-2",
      "r:recurring:r-1",
      "r:recurring:r-2",
      "t:transaction:tx-tr",
      "t:transaction:tx-usd",
      "w:wallet:w-a",
      "w:wallet:w-u",
    ]);
  });
});

describe("wording", () => {
  const words = { t: (key: string, params?: Record<string, string>) => `${key}${params ? JSON.stringify(params) : ""}`, money: (n: number) => `$${n}` };

  it("names what a transfer and a conversion will do", () => {
    expect(
      describeChange({ op: "add", kind: "transfer", date: "2026-12-01", from: "A", to: "B", amount: 100, fee: 2, toAmount: 6, description: "Top up" }, new Map(), words),
    ).toBe(
      'advisor.change.addTransfer{"description":"Top up","date":"2026-12-01","amount":"100","from":"A","to":"B","extra":", advisor.change.fee{\\"amount\\":\\"$2\\"}, advisor.change.received{\\"amount\\":\\"6\\"}"}',
    );
    const refs: RefMap = new Map([["t1a2b3", { kind: "transaction", record: tx({}) }]]);
    expect(describeChange({ op: "convert", kind: "transaction", ref: "t1a2b3", to: "EXPENSE" }, refs, words)).toStartWith("advisor.change.fromTransfer");
    expect(describeChange({ op: "pause", kind: "recurring", ref: "r1a2b3" }, new Map(), words)).toBe('advisor.change.pause{"what":"r1a2b3"}');
  });
});

describe("applying", () => {
  const alpha = wallet("w-a", "Alpha");
  const beta = wallet("w-b", "Beta");
  const dollars = wallet("w-u", "Dollars", "USD");
  const refsOf = (entries: [string, RefMap extends Map<string, infer V> ? V : never][]): RefMap => new Map(entries);
  const run = (changes: Change[], refs: RefMap = new Map()) => runChanges(changes, refs, period);
  const reasonOf = async (promise: Promise<unknown>) => {
    const err = await promise.catch((e) => e);
    expect(err).toBeInstanceOf(PartialApplyError);
    return (err as PartialApplyError).reason as ChangeError;
  };
  const setup = () => {
    spyOn(walletsApi, "fetchWallets").mockResolvedValue([alpha, beta, dollars]);
    return {
      created: spyOn(txApi, "createTransaction").mockResolvedValue({} as any),
      updated: spyOn(txApi, "updateTransaction").mockResolvedValue({} as any),
    };
  };

  it("adds a transfer, with the received amount only between currencies", async () => {
    const { created } = setup();
    await run([{ op: "add", kind: "transfer", date: "2026-12-01", from: "Alpha", to: "Beta", amount: 100, fee: 2, description: "Top up" }]);
    expect(created.mock.calls[0][0]).toEqual({
      type: "TRANSFER",
      amount: 100,
      category: "Transfer Antar Dompet",
      description: "Top up",
      date: "2026-12-01",
      wallet_id: "w-a",
      to_wallet_id: "w-b",
      admin_fee: 2,
    });

    // Between currencies it goes through the wallet transfer, which records what arrived (today only).
    const moved = spyOn(walletsApi, "transferBetweenWallets").mockResolvedValue();
    const cross: Change = { op: "add", kind: "transfer", date: todayLocal(), from: "Alpha", to: "Dollars", amount: 16000, description: "x" };
    expect((await reasonOf(run([cross]))).message).toBe("transactions.errors.toAmountRequired");
    expect((await reasonOf(run([{ ...cross, date: "2020-01-01", toAmount: 1 } as Change]))).message).toBe("advisor.action.transferToday");
    await run([{ ...cross, toAmount: 1, fee: 500 } as Change]);
    expect(moved.mock.calls).toEqual([[{ fromWalletId: "w-a", toWalletId: "w-u", amount: 16000, toAmount: 1, adminFee: 500, note: "x" }]]);
    expect(created).toHaveBeenCalledTimes(1);
  });

  it("converts an expense to a transfer and a transfer back", async () => {
    const { updated } = setup();
    const refs = refsOf([
      ["t1a2b3", { kind: "transaction", record: tx({}) }],
      ["t4c5d6", { kind: "transaction", record: tx({ id: "tx-2", type: "TRANSFER", to_wallet_id: "w-b" }) }],
    ]);
    await run(
      [
        { op: "convert", kind: "transaction", ref: "t1a2b3", to: "TRANSFER", wallet: "Beta", fee: 3 },
        { op: "convert", kind: "transaction", ref: "t4c5d6", to: "INCOME" },
      ],
      refs,
    );
    expect(updated.mock.calls[0][0]).toEqual({ id: "tx-1", type: "TRANSFER", wallet_id: "w-a", to_wallet_id: "w-b", admin_fee: 3 });
    expect(updated.mock.calls[1][0]).toEqual({ id: "tx-2", type: "INCOME", wallet_id: "w-b", to_wallet_id: null, admin_fee: 0 });

    // The row has one amount, so a conversion between currencies is refused either way.
    for (const type of ["INCOME", "EXPENSE"] as const) {
      const one = refsOf([["t1a2b3", { kind: "transaction", record: tx({ type }) }]]);
      const convert: Change = { op: "convert", kind: "transaction", ref: "t1a2b3", to: "TRANSFER", wallet: "Dollars" };
      expect((await reasonOf(run([convert], one))).message).toBe("advisor.action.convertCurrency");
    }
    expect(updated).toHaveBeenCalledTimes(2);
  });

  it("never moves a row to a wallet of another currency, and does not edit a transfer", async () => {
    const { updated } = setup();
    const refs = refsOf([
      ["t1a2b3", { kind: "transaction", record: tx({}) }],
      ["t4c5d6", { kind: "transaction", record: tx({ type: "TRANSFER", to_wallet_id: "w-b" }) }],
    ]);
    const move = (ref: string, wallet: string): Change => ({ op: "edit", kind: "transaction", ref, fields: { wallet } });
    expect((await reasonOf(run([move("t1a2b3", "Dollars")], refs))).message).toBe("transactions.errors.walletCurrencyChange");
    expect((await reasonOf(run([move("t4c5d6", "Beta")], refs))).message).toBe("advisor.action.transferLocked");
    expect(updated).not.toHaveBeenCalled();
    await run([move("t1a2b3", "Beta")], refs);
    expect(updated.mock.calls[0][0]).toEqual({ id: "tx-1", wallet_id: "w-b" });
  });

  it("makes a transaction recurring from its next date, and pauses and resumes schedules", async () => {
    setup();
    const created = spyOn(recurringApi, "createRecurringRule").mockResolvedValue({} as any);
    const toggled = spyOn(recurringApi, "togglePauseRecurringRule").mockResolvedValue();
    const refs = refsOf([
      ["t1a2b3", { kind: "transaction", record: tx({ date: "2026-12-02" }) }],
      ["r1a2b3", { kind: "recurring", record: { id: "r-1" } }],
    ]);
    await run(
      [
        { op: "recur", kind: "transaction", ref: "t1a2b3", interval: "MONTHLY" },
        { op: "pause", kind: "recurring", ref: "r1a2b3" },
        { op: "resume", kind: "recurring", ref: "r1a2b3" },
      ],
      refs,
    );
    expect(created.mock.calls[0][0]).toMatchObject({
      name: "Lunch",
      amount: 100,
      type: "EXPENSE",
      interval: "MONTHLY",
      wallet_id: "w-a",
      to_wallet_id: null,
      admin_fee: 0,
    });
    // Never on or before the transaction's own date: that one already happened.
    expect(created.mock.calls[0][0].next_due_date > "2026-12-02").toBe(true);
    expect(toggled.mock.calls).toEqual([
      ["r-1", true],
      ["r-1", false],
    ]);
  });

  it("refuses a recurring transfer between currencies", async () => {
    setup();
    const created = spyOn(recurringApi, "createRecurringRule").mockResolvedValue({} as any);
    const change: Change = {
      op: "add",
      kind: "recurring",
      name: "Save",
      type: "TRANSFER",
      amount: 5,
      interval: "WEEKLY",
      next: "2027-01-01",
      category: "Transfer",
      wallet: "Alpha",
      toWallet: "Dollars",
    };
    expect((await reasonOf(run([change]))).message).toBe("advisor.action.recurringCurrency");
    expect(created).not.toHaveBeenCalled();
    await run([{ ...change, toWallet: "Beta" } as Change]);
    expect(created.mock.calls[0][0]).toMatchObject({ type: "TRANSFER", wallet_id: "w-a", to_wallet_id: "w-b", next_due_date: "2027-01-01" });
  });

  it("adds and edits a category rule by category name", async () => {
    spyOn(categoriesApi, "fetchCategories").mockResolvedValue([
      { id: "c-1", name: "Transport" },
      { id: "c-2", name: "Food" },
    ] as any);
    const created = spyOn(rulesApi, "createCategoryRule").mockResolvedValue();
    const updated = spyOn(rulesApi, "updateCategoryRule").mockResolvedValue();
    const refs = refsOf([["k1a2b3", { kind: "rule", record: { id: "k-1", categoryId: "c-2", pattern: "cafe" } }]]);
    await run(
      [
        { op: "add", kind: "rule", category: "transport", pattern: "RIDE|CAB" },
        { op: "edit", kind: "rule", ref: "k1a2b3", fields: { category: "Transport" } },
      ],
      refs,
    );
    expect(created.mock.calls[0][0]).toEqual({ categoryId: "c-1", pattern: "RIDE|CAB" });
    expect(updated.mock.calls[0]).toEqual(["k-1", { categoryId: "c-1", pattern: "cafe" }]);
    expect((await reasonOf(run([{ op: "add", kind: "rule", category: "Nope", pattern: "x" }]))).message).toBe("advisor.action.unknownCategory");
  });
});
