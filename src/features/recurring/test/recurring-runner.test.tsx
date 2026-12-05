import { describe, it, expect, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider } from "@/i18n/I18nContext";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { RecurringPage } from "../view/recurring-page";
import { RecurringAutoRunner } from "../components/recurring-auto-runner";
import { runDueRecurringRules, occurrenceAt, updateRecurringRule, todayLocal } from "../query/recurring";
import { fakeSupabase } from "@/test/fakeSupabase";

const BCA = "11111111-1111-1111-1111-111111111111";
const MANDIRI = "22222222-2222-2222-2222-222222222222";

const walletRow = (id: string) => fakeSupabase.tables.wallets.find((w) => w.id === id)!;
const ruleRow = (id: string) => fakeSupabase.tables.recurring_rules.find((r) => r.id === id)!;
const autoTxs = () => fakeSupabase.tables.transactions.filter((t) => String(t.notes || "").startsWith("recurring:"));

function setRules(...rules: Array<Record<string, any>>) {
  fakeSupabase.tables.recurring_rules = rules.map((r, i) => ({
    id: `rule-${i + 1}`,
    name: `Rule ${i + 1}`,
    amount: 100000,
    type: "EXPENSE",
    interval: "MONTHLY",
    category: "Tagihan",
    is_paused: false,
    wallet_id: BCA,
    next_due_date: "2026-09-15",
    ...r,
  }));
}

afterEach(() => cleanup());

describe("occurrenceAt (pure date math)", () => {
  it("MONTHLY clamps to month end without drifting: 31 Jan -> 28 Feb -> 31 Mar -> 30 Apr", () => {
    expect([1, 2, 3].map((k) => occurrenceAt("2026-01-31", "MONTHLY", k))).toEqual([
      "2026-02-28",
      "2026-03-31",
      "2026-04-30",
    ]);
  });

  it("MONTHLY in a leap year gives 29 Feb; crosses the year boundary", () => {
    expect(occurrenceAt("2028-01-31", "MONTHLY", 1)).toBe("2028-02-29");
    expect(occurrenceAt("2026-11-15", "MONTHLY", 3)).toBe("2027-02-15");
  });

  it("WEEKLY adds 7 days across month and year ends; YEARLY clamps 29 Feb", () => {
    expect(occurrenceAt("2026-12-28", "WEEKLY", 1)).toBe("2027-01-04");
    expect(occurrenceAt("2026-12-28", "WEEKLY", 2)).toBe("2027-01-11");
    expect(occurrenceAt("2028-02-29", "YEARLY", 1)).toBe("2029-02-28");
    expect(occurrenceAt("2028-02-29", "YEARLY", 4)).toBe("2032-02-29");
  });
});

describe("runDueRecurringRules", () => {
  it("catches up 3 missed monthly periods: 3 transactions at the occurrence dates, wallet debited 3 times", async () => {
    setRules({ next_due_date: "2026-09-15", amount: 250000, name: "Netflix", category: "Hiburan" });
    const res = await runDueRecurringRules("2026-11-20");

    expect(res).toEqual({ created: 3, skipped: [], errors: [] });
    const txs = autoTxs().sort((a, b) => a.date.localeCompare(b.date));
    expect(txs.map((t) => t.date)).toEqual(["2026-09-15", "2026-10-15", "2026-11-15"]);
    expect(txs.every((t) => t.wallet_id === BCA && t.type === "EXPENSE" && t.amount === 250000)).toBe(true);
    expect(txs[0].description).toBe("Netflix");
    expect(txs[0].category).toBe("Hiburan");
    expect(txs[0].notes).toBe("recurring:rule-1");
    expect(walletRow(BCA).balance).toBe(14500000 - 3 * 250000);
    expect(ruleRow("rule-1").next_due_date).toBe("2026-12-15");
  });

  it("month-end clamp: a rule on the 31st posts on 28/31/30", async () => {
    setRules({ next_due_date: "2026-01-31" });
    await runDueRecurringRules("2026-04-30");
    expect(autoTxs().map((t) => t.date).sort()).toEqual(["2026-01-31", "2026-02-28", "2026-03-31", "2026-04-30"]);
    expect(ruleRow("rule-1").next_due_date).toBe("2026-05-31");
  });

  it("weekly and yearly rules advance by their interval", async () => {
    setRules(
      { name: "W", interval: "WEEKLY", next_due_date: "2026-11-01", amount: 1000 },
      { name: "Y", interval: "YEARLY", next_due_date: "2025-03-10", amount: 5000 }
    );
    const res = await runDueRecurringRules("2026-11-15");
    expect(res.created).toBe(3 + 2); // W: 11-01, 11-08, 11-15 ; Y: 2025-03-10, 2026-03-10
    expect(ruleRow("rule-1").next_due_date).toBe("2026-11-22");
    expect(ruleRow("rule-2").next_due_date).toBe("2027-03-10");
  });

  it("INCOME credits the wallet; a rule not yet due and a paused rule are left alone", async () => {
    setRules(
      { type: "INCOME", amount: 700000, next_due_date: "2026-11-15" },
      { next_due_date: "2026-12-01" },
      { is_paused: true, next_due_date: "2026-01-01" }
    );
    const res = await runDueRecurringRules("2026-11-15");
    expect(res.created).toBe(1);
    expect(walletRow(BCA).balance).toBe(14500000 + 700000);
    expect(ruleRow("rule-2").next_due_date).toBe("2026-12-01");
    expect(ruleRow("rule-3").next_due_date).toBe("2026-01-01");
  });

  it("each rule debits ITS OWN wallet", async () => {
    setRules({ wallet_id: BCA, amount: 100 }, { wallet_id: MANDIRI, amount: 300 });
    await runDueRecurringRules("2026-09-15");
    expect(walletRow(BCA).balance).toBe(14500000 - 100);
    expect(walletRow(MANDIRI).balance).toBe(8250000 - 300);
  });

  it("skips a rule whose wallet is missing or archived without crashing the others", async () => {
    walletRow(MANDIRI).is_archived = true;
    setRules(
      { name: "Gone", wallet_id: "deleted-wallet" },
      { name: "Archived", wallet_id: MANDIRI },
      { name: "NoWallet", wallet_id: null },
      { name: "Fine", wallet_id: BCA, amount: 5 }
    );
    const res = await runDueRecurringRules("2026-09-15");
    expect(res.created).toBe(1);
    expect(res.skipped.map((s) => s.name).sort()).toEqual(["Archived", "Gone", "NoWallet"]);
    expect(ruleRow("rule-1").next_due_date).toBe("2026-09-15"); // untouched, retried once fixed
  });

  it("two concurrent runs create exactly one transaction per occurrence", async () => {
    setRules({ next_due_date: "2026-11-15", amount: 1000 });
    const [a, b] = await Promise.all([runDueRecurringRules("2026-11-15"), runDueRecurringRules("2026-11-15")]);
    expect(a.created + b.created).toBe(1);
    expect(autoTxs()).toHaveLength(1);
    expect(walletRow(BCA).balance).toBe(14500000 - 1000);
    expect(ruleRow("rule-1").next_due_date).toBe("2026-12-15");
  });

  it("concurrent runs over several missed periods still never duplicate an occurrence", async () => {
    setRules({ next_due_date: "2026-06-15" });
    await Promise.all([runDueRecurringRules("2026-11-15"), runDueRecurringRules("2026-11-15"), runDueRecurringRules("2026-11-15")]);
    const dates = autoTxs().map((t) => t.date).sort();
    expect(dates).toEqual(["2026-06-15", "2026-07-15", "2026-08-15", "2026-09-15", "2026-10-15", "2026-11-15"]);
    expect(walletRow(BCA).balance).toBe(14500000 - 6 * 100000);
  });

  it("a failing transaction insert rolls the claim back and reports the error", async () => {
    setRules({ next_due_date: "2026-11-15" });
    fakeSupabase.failTable("transactions", "insert denied");
    const res = await runDueRecurringRules("2026-11-15");
    expect(res.created).toBe(0);
    expect(res.errors).toEqual([{ id: "rule-1", name: "Rule 1", message: "insert denied" }]);
    expect(ruleRow("rule-1").next_due_date).toBe("2026-11-15");
    expect(walletRow(BCA).balance).toBe(14500000);

    fakeSupabase.failTable("transactions", null);
    expect((await runDueRecurringRules("2026-11-15")).created).toBe(1); // retried next time
  });

  it("a second run right after the first does nothing (idempotent)", async () => {
    setRules({ next_due_date: "2026-10-15" });
    expect((await runDueRecurringRules("2026-11-15")).created).toBe(2);
    expect((await runDueRecurringRules("2026-11-15")).created).toBe(0);
    expect(autoTxs()).toHaveLength(2);
  });
});

describe("updateRecurringRule", () => {
  it("edits every field; a wallet is required", async () => {
    setRules({});
    const updated = await updateRecurringRule("rule-1", {
      name: "Edited",
      amount: 42,
      type: "INCOME",
      interval: "YEARLY",
      next_due_date: "2027-01-01",
      category: "Gaji",
      wallet_id: MANDIRI,
    });
    expect(updated.wallet_name).toBe("Mandiri");
    expect(ruleRow("rule-1")).toMatchObject({
      name: "Edited",
      amount: 42,
      type: "INCOME",
      interval: "YEARLY",
      next_due_date: "2027-01-01",
      category: "Gaji",
      wallet_id: MANDIRI,
    });
    await expect(
      updateRecurringRule("rule-1", { ...updated, wallet_id: "" } as any)
    ).rejects.toThrow("recurring.errors.walletRequired");
    await expect(
      updateRecurringRule("nope", {
        name: "x", amount: 1, type: "EXPENSE", interval: "MONTHLY", next_due_date: "2027-01-01", category: "x", wallet_id: BCA,
      })
    ).rejects.toThrow("recurring.errors.notFound");
  });
});

function renderWith(ui: React.ReactNode, user: AuthContextType["user"] = null) {
  window.localStorage.setItem("spend_locale", "id");
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const auth = { user, session: null, isLoading: false } as unknown as AuthContextType;
  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={auth}>
        <I18nProvider>
          <MemoryRouter>{ui}</MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

const submitFormOf = (el: HTMLElement) => fireEvent.submit(el.closest("form")!);
const yesterday = () => occurrenceAt(todayLocal(), "WEEKLY", -1); // one week ago: due, weekly

describe("RecurringPage UI", () => {
  it("edit button opens the same form prefilled; Enter saves name, amount and wallet", async () => {
    setRules({ name: "Gym", amount: 300000, next_due_date: "2099-01-01" });
    renderWith(<RecurringPage />);
    fireEvent.click(await screen.findByLabelText("Ubah Gym"));

    const name = await screen.findByDisplayValue("Gym");
    expect(screen.getByDisplayValue("300000")).toBeDefined();
    fireEvent.change(name, { target: { value: "Gym Premium" } });
    fireEvent.change(screen.getByDisplayValue("300000"), { target: { value: "450000" } });
    submitFormOf(name);

    await waitFor(() => expect(ruleRow("rule-1").name).toBe("Gym Premium"));
    expect(ruleRow("rule-1").amount).toBe(450000);
    expect(ruleRow("rule-1").wallet_id).toBe(BCA);
    await screen.findByText("Gym Premium");
  });

  it("shows a translated warning for rules whose wallet is gone, and requires a new wallet to save", async () => {
    setRules({ name: "Orphan", wallet_id: "deleted-wallet", next_due_date: "2099-01-01" });
    renderWith(<RecurringPage />);
    await screen.findByText(/tidak dapat dijalankan karena dompetnya tidak ada atau diarsipkan: Orphan/);

    fireEvent.click(screen.getByLabelText("Ubah Orphan"));
    const name = await screen.findByDisplayValue("Orphan");
    submitFormOf(name); // wallet is blank because the old one no longer exists
    await screen.findByText(/Pilih dompet yang akan dikenai transaksi/);
    expect(ruleRow("rule-1").wallet_id).toBe("deleted-wallet");
  });

  it("opening the page runs due rules and refreshes the list", async () => {
    setRules({ name: "Due", amount: 1000, interval: "WEEKLY", next_due_date: yesterday() });
    renderWith(<RecurringPage />);
    await waitFor(() => expect(autoTxs().length).toBeGreaterThanOrEqual(1));
    await waitFor(() => expect(walletRow(BCA).balance).toBeLessThan(14500000));
    expect(ruleRow("rule-1").next_due_date > todayLocal()).toBe(true);
  });
});

describe("RecurringAutoRunner (mounted in the authenticated layout)", () => {
  const user = { id: "u1", email: "a@b.c", user_metadata: {} } as AuthContextType["user"];

  it("runs once for a logged-in user and shows how many transactions were created", async () => {
    setRules({ name: "Due", amount: 1000, interval: "WEEKLY", next_due_date: yesterday() });
    renderWith(<RecurringAutoRunner />, user);
    await screen.findByText(/transaksi berulang dibuat otomatis/);
    expect(autoTxs().length).toBeGreaterThanOrEqual(1);
  });

  it("does nothing for a logged-out user", async () => {
    setRules({ name: "Due", amount: 1000, interval: "WEEKLY", next_due_date: yesterday() });
    renderWith(<RecurringAutoRunner />, null);
    await new Promise((r) => setTimeout(r, 50));
    expect(autoTxs()).toHaveLength(0);
    expect(ruleRow("rule-1").next_due_date).toBe(yesterday());
  });

  it("catches up again when the tab is shown after a rule fell due", async () => {
    setRules({ name: "Later", amount: 1000, interval: "WEEKLY", next_due_date: "2999-01-01" });
    renderWith(<RecurringAutoRunner />, user);
    await new Promise((r) => setTimeout(r, 50));
    expect(autoTxs()).toHaveLength(0);

    // The rule falls due while the tab sits in the background.
    ruleRow("rule-1").next_due_date = yesterday();
    fireEvent(document, new window.Event("visibilitychange"));
    await screen.findByText(/transaksi berulang dibuat otomatis/);
    expect(autoTxs().length).toBeGreaterThanOrEqual(1);
  });

  it("a failed catch-up on returning to the tab stays quiet", async () => {
    setRules({ name: "Later", amount: 1000, interval: "WEEKLY", next_due_date: "2999-01-01" });
    renderWith(<RecurringAutoRunner />, user);
    await new Promise((r) => setTimeout(r, 50));
    ruleRow("rule-1").next_due_date = yesterday();
    fakeSupabase.failTable("recurring_rules", "offline");
    fireEvent(document, new window.Event("visibilitychange"));
    await new Promise((r) => setTimeout(r, 100));
    expect(screen.queryByRole("alert")).toBeNull();
    fakeSupabase.failTable("recurring_rules", null);
  });

  it("shows an error notice when the run fails", async () => {
    setRules({ name: "Due", amount: 1000, interval: "WEEKLY", next_due_date: yesterday() });
    fakeSupabase.failTable("transactions", "insert denied");
    renderWith(<RecurringAutoRunner />, user);
    await screen.findByText(/Gagal menjalankan jadwal berulang: insert denied/);
  });
});
