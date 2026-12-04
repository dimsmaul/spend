// The proposal card for the advisor's newer changes. Synthetic data; every write is a fake.
import { afterEach, expect, mock, spyOn, test } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import * as cutoffQueries from "@/features/cutoff/query/queries";
import * as categoriesApi from "@/features/categories/query/categories";
import * as rulesApi from "@/features/categories/query/rules";
import * as goalsApi from "@/features/goals/query/goals";
import * as txApi from "@/features/transactions/query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import { supabase } from "@/lib/supabase";
import type { Transaction, Wallet } from "@/types";
import { buildContext, type RefMap } from "../domain/context";
import * as advisorApi from "../query/advisor";
import * as askApi from "../query/ask-advisor";
import { AdvisorPage } from "../view/advisor-page";

afterEach(() => {
  cleanup();
  mock.restore();
});

const alpha = { id: "w-a", name: "Alpha", type: "BANK", balance: 1000, currency: "IDR" } as Wallet;
const beta = { id: "w-b", name: "Beta", type: "BANK", balance: 0, currency: "IDR" } as Wallet;
const dollars = { id: "w-u", name: "Dollars", type: "BANK", balance: 5, currency: "USD" } as Wallet;
const row = (id: string, over: Partial<Transaction> = {}): Transaction => ({
  id,
  type: "EXPENSE",
  amount: 100,
  category: "Food",
  description: `RIDE ${id}`,
  date: "2026-11-10",
  wallet_id: "w-a",
  wallet_name: "Alpha",
  currency: "IDR",
  ...over,
});
const period = { label: "2026-12", start: "2026-12-01", end: "2026-12-31" };

function setup(reply: string, transactions: Transaction[] = []) {
  localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  spyOn(cutoffQueries, "useCutoff").mockReturnValue({ data: undefined, isLoading: false } as any);
  const store: any[] = [];
  spyOn(advisorApi, "fetchAdvisorMessages").mockImplementation(async () => [...store]);
  const saved = spyOn(advisorApi, "saveAdvisorMessage").mockImplementation(async (m) => {
    const message = { id: crypto.randomUUID(), role: m.role, text: m.text, created_at: new Date().toISOString() };
    store.push(message);
    return message;
  });
  spyOn(askApi, "loadContextData").mockResolvedValue({ wallets: [alpha, beta, dollars], transactions });
  spyOn(askApi, "askAdvisor").mockResolvedValue(reply);
  spyOn(walletsApi, "fetchWallets").mockResolvedValue([alpha, beta, dollars]);
  spyOn(txApi, "fetchTransactions").mockResolvedValue(transactions);
  spyOn(rulesApi, "fetchCategoryRules").mockResolvedValue([]);
  spyOn(goalsApi, "fetchGoals").mockResolvedValue([]);
  spyOn(categoriesApi, "fetchCategories").mockResolvedValue([{ id: "c1", name: "Food" }, { id: "c2", name: "Transport" }] as any);
  const updated = spyOn(txApi, "updateTransaction").mockResolvedValue({} as any);
  // A bulk edit is one database call; this fake keeps nothing.
  const rpc = spyOn(supabase, "rpc").mockResolvedValue({ data: null, error: null } as any);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <AdvisorPage />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return { saved, updated, rpc };
}

/** What the one bulk call was asked to do, per row. */
const sent = (rpc: { mock: { calls: any[][] } }) => rpc.mock.calls.map(([name, args]) => [name, args.p_changes]);

async function ask(text: string) {
  const box = screen.getByRole("textbox") as HTMLTextAreaElement;
  act(() => {
    fireEvent.change(box, { target: { value: text } });
  });
  await act(async () => {
    fireEvent.keyDown(box, { key: "Enter" });
  });
}

const confirm = () =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name: "Confirm" }));
  });

test("a bulk edit shows the engine's preview, saves nothing until Confirm, then applies exactly that plan", async () => {
  const rows = [
    row("a"),
    row("b"),
    row("c", { category: "Transport" }), // already set
    row("d", { type: "TRANSFER", to_wallet_id: "w-b" }), // a transfer keeps its category
    row("e", { date: "2026-12-01" }), // outside the dates
  ];
  const { saved, rpc } = setup(
    `Re-tagging rides.\n<bulk>\n{"filter":{"from":"2026-11-01","to":"2026-11-30","q":"ride"},"set":{"category":"Transport"}}\n</bulk>`,
    rows,
  );
  await ask("move all RIDE rows of last month to Transport");

  await waitFor(() => expect(screen.getByText("4 transactions match; 2 will change:")).toBeDefined());
  expect(screen.getByText("1 transfers skipped: their category, type and wallets stay as they are.")).toBeDefined();
  expect(screen.getByText("1 skipped: already set.")).toBeDefined();
  expect(screen.getAllByText(/Food → Transport/)).toHaveLength(2);
  expect(rpc).not.toHaveBeenCalled();

  await confirm();
  await waitFor(() => expect(saved.mock.calls.at(-1)?.[0].text).toBe("Changed 2 transactions."));
  expect(sent(rpc)).toEqual([
    [
      "bulk_edit_transactions",
      [
        { id: "a", op: "update", set: expect.objectContaining({ category: "Transport" }) },
        { id: "b", op: "update", set: expect.objectContaining({ category: "Transport" }) },
      ],
    ],
  ]);
});

test("a bulk edit the database refuses keeps nothing and stays on the card", async () => {
  const { rpc, saved } = setup(`<bulk>{"filter":{"q":"ride"},"set":{"category":"Transport"}}</bulk>`, [row("a"), row("b")]);
  rpc.mockResolvedValue({ data: null, error: { message: "db down", details: "b" } } as any);
  await ask("tag rides");
  await waitFor(() => expect(screen.getByText("2 transactions match; 2 will change:")).toBeDefined());
  await confirm();
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("db down"));
  expect(saved.mock.calls.some(([m]) => m.text.startsWith("Changed"))).toBe(false);
  expect(screen.getByRole("button", { name: "Confirm" })).toBeDefined();
});

test("a bulk edit says so when the database function is not deployed yet", async () => {
  const { rpc } = setup(`<bulk>{"filter":{"q":"ride"},"set":{"category":"Transport"}}</bulk>`, [row("a")]);
  rpc.mockResolvedValue({ data: null, error: { code: "PGRST202", message: "Could not find the function" } } as any);
  await ask("tag rides");
  await waitFor(() => expect(screen.getByText("1 transactions match; 1 will change:")).toBeDefined());
  await confirm();
  await waitFor(() => expect(screen.getByRole("alert")).toBeDefined());
  const shown = screen.getByRole("alert").textContent ?? "";
  expect(shown).not.toContain("transactions.bulk.errors.notDeployed");
  expect(shown).not.toContain("Could not find the function");
});

test("turning moves into transfers merges a row with its other half and converts the rest", async () => {
  const rows = [
    row("out", { description: "To Beta" }), // its other half is in Beta: merged
    row("in", { type: "INCOME", wallet_id: "w-b", wallet_name: "Beta", date: "2026-11-11", description: "From Alpha" }),
    row("solo", { amount: 70, description: "Cash out" }), // no other half: converted
    row("there", { wallet_id: "w-b", wallet_name: "Beta", description: "Already Beta" }), // already in Beta: skipped
  ];
  const { rpc, saved } = setup(
    `<bulk>{"filter":{"wallets":["Alpha"],"from":"2026-11-01","to":"2026-11-30"},"set":{"transfer":"Beta","fee":5}}</bulk>`,
    rows,
  );
  await ask("my Alpha to Beta moves this month were transfers");

  await waitFor(() => expect(screen.getByText(/merged with their other half/)).toBeDefined());
  expect(screen.getByText(/1 merged with their other half and 1 turned into transfers/)).toBeDefined();
  expect(screen.getByText(/merged with "From Alpha" \(Beta\) into one transfer Alpha → Beta/)).toBeDefined();
  expect(screen.getByText(/becomes a transfer Alpha → Beta/)).toBeDefined();
  expect(screen.getByText(/removed: merged into the transfer above/)).toBeDefined();
  expect(rpc).not.toHaveBeenCalled();

  await confirm();
  await waitFor(() => expect(saved.mock.calls.at(-1)?.[0].text).toStartWith("Changed"));
  const [[name, changes]] = sent(rpc);
  expect(name).toBe("bulk_edit_transactions");
  const byId = Object.fromEntries(changes.map((c: any) => [c.id, c]));
  expect(byId.out).toMatchObject({ op: "update", set: { type: "TRANSFER", to_wallet_id: "w-b", admin_fee: 0 } });
  expect(byId.in).toEqual({ id: "in", op: "delete" });
  expect(byId.solo).toMatchObject({ op: "update", set: { type: "TRANSFER", to_wallet_id: "w-b", admin_fee: 5 } });
  expect(byId.there).toBeUndefined();
});

test("a bulk wallet move skips rows that would change currency and shows the new wallet", async () => {
  const { rpc } = setup(`<bulk>{"filter":{"q":"ride"},"set":{"wallet":"Beta"}}</bulk>`, [row("a"), row("u", { wallet_id: "w-u", wallet_name: "Dollars", currency: "USD" })]);
  await ask("move rides to Beta");
  await waitFor(() => expect(screen.getByText("2 transactions match; 1 will change:")).toBeDefined());
  expect(screen.getByText(/Alpha → Beta/)).toBeDefined();
  expect(screen.getByText("1 skipped: that wallet uses another currency.")).toBeDefined();
  await confirm();
  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
  expect(sent(rpc)[0][1]).toEqual([{ id: "a", op: "update", set: expect.objectContaining({ wallet_id: "w-b" }) }]);
});

test("re-applying category rules uses the user's rules and skips rows none matches", async () => {
  const { rpc } = setup(`<bulk>{"filter":{"from":"2026-11-01","to":"2026-11-30"},"set":{"rules":true}}</bulk>`, [
    row("a"),
    row("n", { description: "Groceries" }),
  ]);
  spyOn(rulesApi, "fetchCategoryRules").mockResolvedValue([{ id: "k-1", categoryId: "c2", category: "Transport", pattern: "RIDE", position: 1 }]);
  await ask("re-apply my rules to last month");
  await waitFor(() => expect(screen.getByText("2 transactions match; 1 will change:")).toBeDefined());
  expect(screen.getByText("1 skipped: no category rule matches.")).toBeDefined();
  await confirm();
  await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
  expect(sent(rpc)[0][1]).toEqual([{ id: "a", op: "update", set: expect.objectContaining({ category: "Transport" }) }]);
});

test("a bulk edit naming an unknown wallet offers nothing to confirm", async () => {
  setup(`<bulk>{"filter":{"wallets":["Gamma"]},"set":{"category":"Transport"}}</bulk>`, [row("a")]);
  await ask("tag Gamma");
  await waitFor(() => expect(screen.getByText(/No single wallet is named "Gamma"/)).toBeDefined());
  expect(screen.queryByRole("button", { name: "Confirm" })).toBeNull();
});

test("converting to a transfer waits on the card, then runs through the convert code", async () => {
  const expense = row("x", { date: "2026-12-03", description: "Top up" });
  const refs: RefMap = new Map();
  buildContext(["transactions"], { transactions: [expense], wallets: [alpha, beta] }, period, "2026-12-05", refs);
  const ref = [...refs.keys()][0];
  const { saved, updated } = setup(
    `It was a transfer.\n<changes>\n{"op":"convert","ref":"${ref}","to":"TRANSFER","wallet":"Beta","fee":2}\n</changes>`,
    [expense],
  );
  await ask("that top up was a transfer to Beta @transactions");

  await waitFor(() => expect(screen.getByText("1 changes wait for your confirmation:")).toBeDefined());
  expect(screen.getByText(/Turn "Top up" on 2026-12-03 .* into a transfer with Beta, fee/)).toBeDefined();
  expect(updated).not.toHaveBeenCalled();

  await confirm();
  await waitFor(() => expect(saved.mock.calls.at(-1)?.[0].text).toStartWith("✓ Turn"));
  expect(updated.mock.calls[0][0]).toEqual({ id: "x", type: "TRANSFER", wallet_id: "w-a", to_wallet_id: "w-b", admin_fee: 2 });
});

test("moving a wallet's rows into a wallet of another currency is refused", async () => {
  const { updated } = setup(`Moving.\n<move from="Alpha" to="Dollars"></move>`, [row("a")]);
  await ask("move Alpha into Dollars");
  await waitFor(() => expect(screen.getByText(/This wallet uses another currency/)).toBeDefined());
  expect(screen.queryByRole("button", { name: "Confirm" })).toBeNull();
  expect(updated).not.toHaveBeenCalled();
});
