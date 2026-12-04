// The advisor and the Inbox: drafts in the context, editing, approving and discarding them, applying the
// category rules, and sending an import to the Inbox. Synthetic data; every write is a fake.
import { afterEach, describe, expect, it, mock, spyOn, test } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { I18nProvider, LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";
import * as cutoffQueries from "@/features/cutoff/query/queries";
import * as categoriesApi from "@/features/categories/query/categories";
import * as rulesApi from "@/features/categories/query/rules";
import * as inboxApi from "@/features/inbox/query/inbox";
import type { InboxItem } from "@/features/inbox/types";
import * as txApi from "@/features/transactions/query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import type { Wallet } from "@/types";
import { splitReply, waitsForConfirm, type Change } from "../domain/actions";
import { buildContext, type RefMap } from "../domain/context";
import * as advisorApi from "../query/advisor";
import { ChangeError, runChanges } from "../query/apply-changes";
import { PartialApplyError } from "../query/apply-proposal";
import * as askApi from "../query/ask-advisor";
import { AdvisorPage } from "../view/advisor-page";

afterEach(() => {
  cleanup();
  mock.restore();
});

const alpha = { id: "w-a", name: "Alpha", type: "BANK", balance: 0, currency: "IDR" } as Wallet;
const beta = { id: "w-b", name: "Beta", type: "BANK", balance: 0, currency: "IDR" } as Wallet;
const dollars = { id: "w-u", name: "Dollars", type: "BANK", balance: 0, currency: "USD" } as Wallet;
const draft = (id: string, over: Partial<InboxItem> = {}): InboxItem => ({
  id,
  source: "BANK_PDF",
  type: "EXPENSE",
  description: `RIDE ${id}`,
  amount: 100,
  date: "2026-12-02",
  category: "Lainnya",
  wallet_id: "w-a",
  wallet_name: "Alpha",
  status: "PENDING",
  ...over,
});
const period = { label: "2026-12", start: "2026-12-01", end: "2026-12-31" };
const block = (...lines: string[]) => `Ok.\n<changes>\n${lines.join("\n")}\n</changes>`;
const changesOf = (reply: string) => {
  const out = splitReply(reply);
  return out.proposal?.kind === "changes" ? out.proposal.changes : out.error;
};

describe("parsing draft lines", () => {
  it("reads edits, approvals, discards and applying the rules", () => {
    expect(
      changesOf(
        block(
          `{"op":"edit","ref":"i1a2b3","category":"Transport","wallet":"Beta","type":"INCOME"}`,
          `{"op":"approve","ref":"i1a2b3"}`,
          `{"op":"discard","kind":"draft","ref":"i4c5d6"}`,
          `{"op":"rules","kind":"inbox"}`,
        ),
      ),
    ).toEqual([
      { op: "edit", kind: "draft", ref: "i1a2b3", fields: { category: "Transport", wallet: "Beta", type: "INCOME" } },
      { op: "approve", kind: "draft", ref: "i1a2b3" },
      { op: "discard", kind: "draft", ref: "i4c5d6" },
      { op: "rules", kind: "inbox" },
    ]);
  });

  it("refuses wrong draft lines", () => {
    for (const bad of [
      `{"op":"edit","ref":"i1a2b3","amount":5}`, // the amount of a draft is not changed
      `{"op":"edit","ref":"i1a2b3","type":"TRANSFER"}`,
      `{"op":"approve","ref":"t1a2b3"}`, // only drafts are approved
      `{"op":"approve","ref":"i1a2b3","wallet":"Beta"}`,
      `{"op":"delete","ref":"i1a2b3"}`, // drafts are discarded, not deleted
      `{"op":"rules","kind":"transactions"}`,
      `{"op":"rules","kind":"inbox","ref":"i1a2b3"}`,
    ]) {
      expect(changesOf(block(bad))).toBe("advisor.action.invalid");
    }
  });

  it("runs draft edits at once; approvals, discards and the rules wait for Confirm", () => {
    expect(waitsForConfirm({ op: "edit", kind: "draft", ref: "i1a2b3", fields: { category: "T" } })).toBe(false);
    for (const change of [
      { op: "approve", kind: "draft", ref: "i1a2b3" },
      { op: "discard", kind: "draft", ref: "i1a2b3" },
      { op: "rules", kind: "inbox" },
    ] as Change[]) {
      expect(waitsForConfirm(change)).toBe(true);
    }
  });
});

describe("drafts in the context", () => {
  it("lists pending drafts with an i ref, the amount in their wallet's currency, and the source", () => {
    const refs: RefMap = new Map();
    const text = buildContext(
      ["inbox"],
      { inbox: [draft("d-1"), draft("d-2", { wallet_id: "w-u", wallet_name: "Dollars", amount: 2.5, type: "INCOME", source: "RECEIPT" })], wallets: [alpha, dollars] },
      period,
      "2026-12-05",
      refs,
    );
    expect(text).toContain("## Inbox drafts");
    expect(text).toMatch(/i[0-9a-z]+ \| 2026-12-02 \| EXPENSE \| 100 \| Lainnya \| RIDE d-1 \| Alpha \| BANK_PDF/);
    expect(text).toMatch(/i[0-9a-z]+ \| 2026-12-02 \| INCOME \| 2.5 USD \| Lainnya \| RIDE d-2 \| Dollars \| RECEIPT/);
    expect([...refs.values()].map((entry) => `${entry.kind}:${entry.record.id}`)).toEqual(["draft:d-1", "draft:d-2"]);
  });
});

describe("applying draft changes", () => {
  const refsOf = (...items: [string, InboxItem][]): RefMap => new Map(items.map(([ref, record]) => [ref, { kind: "draft" as const, record }]));
  const run = (changes: Change[], refs: RefMap = new Map()) => runChanges(changes, refs, period);
  const reasonOf = async (promise: Promise<unknown>) => {
    const err = await promise.catch((e) => e);
    expect(err).toBeInstanceOf(PartialApplyError);
    return (err as PartialApplyError).reason as ChangeError;
  };

  it("edits a draft, and keeps its wallet in the same currency", async () => {
    spyOn(walletsApi, "fetchWallets").mockResolvedValue([alpha, beta, dollars]);
    const updated = spyOn(inboxApi, "updateInboxItem").mockResolvedValue();
    const refs = refsOf(["i1a2b3", draft("d-1")]);
    await run([{ op: "edit", kind: "draft", ref: "i1a2b3", fields: { category: "Transport", wallet: "beta", date: "2026-12-03" } }], refs);
    expect(updated.mock.calls).toEqual([["d-1", { category: "Transport", date: "2026-12-03", wallet_id: "w-b" }]]);
    const err = await reasonOf(run([{ op: "edit", kind: "draft", ref: "i1a2b3", fields: { wallet: "Dollars" } }], refs));
    expect(err.message).toBe("advisor.action.draftCurrency");
    expect(updated).toHaveBeenCalledTimes(1);
  });

  it("approves drafts next to each other in one call, all or nothing", async () => {
    const approved = spyOn(inboxApi, "approveInboxItems").mockResolvedValue(2);
    const refs = refsOf(["i1a2b3", draft("d-1")], ["i4c5d6", draft("d-2")]);
    await run(
      [
        { op: "approve", kind: "draft", ref: "i1a2b3" },
        { op: "approve", kind: "draft", ref: "i4c5d6" },
      ],
      refs,
    );
    expect(approved.mock.calls).toEqual([[["d-1", "d-2"], null]]);
  });

  it("refuses to approve a draft without a wallet, approving none of the batch", async () => {
    const approved = spyOn(inboxApi, "approveInboxItems").mockResolvedValue(1);
    const refs = refsOf(["i1a2b3", draft("d-1")], ["i4c5d6", draft("d-2", { wallet_id: null, wallet_name: "" })]);
    const err = await reasonOf(
      run(
        [
          { op: "approve", kind: "draft", ref: "i1a2b3" },
          { op: "approve", kind: "draft", ref: "i4c5d6" },
        ],
        refs,
      ),
    );
    expect(err.message).toBe("advisor.action.draftNoWallet");
    expect(err.params).toEqual({ name: "RIDE d-2" });
    expect(approved).not.toHaveBeenCalled();
  });

  it("discards drafts in one call", async () => {
    const discarded = spyOn(inboxApi, "discardInboxItems").mockResolvedValue();
    await run([{ op: "discard", kind: "draft", ref: "i1a2b3" }], refsOf(["i1a2b3", draft("d-1")]));
    expect(discarded.mock.calls).toEqual([[["d-1"]]]);
  });

  it("applies the category rules to the drafts they match", async () => {
    spyOn(inboxApi, "fetchInbox").mockResolvedValue([
      draft("d-1"),
      draft("d-2", { description: "Groceries" }),
      draft("d-3", { category: "Transport" }),
    ]);
    spyOn(rulesApi, "fetchCategoryRules").mockResolvedValue([{ id: "k-1", categoryId: "c-1", category: "Transport", pattern: "RIDE", position: 1 }]);
    const updated = spyOn(inboxApi, "updateInboxItem").mockResolvedValue();
    await run([{ op: "rules", kind: "inbox" }]);
    expect(updated.mock.calls).toEqual([["d-1", { category: "Transport" }]]);
  });
});

function setup(reply: string, inbox: InboxItem[] = []) {
  localStorage.setItem(LOCALE_STORAGE_KEY, "en");
  spyOn(cutoffQueries, "useCutoff").mockReturnValue({ data: undefined, isLoading: false } as any);
  const store: any[] = [];
  spyOn(advisorApi, "fetchAdvisorMessages").mockImplementation(async () => [...store]);
  const saved = spyOn(advisorApi, "saveAdvisorMessage").mockImplementation(async (m) => {
    const message = { id: crypto.randomUUID(), role: m.role, text: m.text, created_at: new Date().toISOString() };
    store.push(message);
    return message;
  });
  spyOn(askApi, "loadContextData").mockResolvedValue({ wallets: [alpha, beta], inbox });
  spyOn(askApi, "askAdvisor").mockResolvedValue(reply);
  spyOn(walletsApi, "fetchWallets").mockResolvedValue([alpha, beta]);
  spyOn(txApi, "fetchTransactions").mockResolvedValue([]);
  spyOn(categoriesApi, "fetchCategories").mockResolvedValue([{ id: "c1", name: "Food" }] as any);
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <I18nProvider>
        <AdvisorPage />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return { saved };
}

async function ask(text: string) {
  const box = screen.getByRole("textbox") as HTMLTextAreaElement;
  act(() => {
    fireEvent.change(box, { target: { value: text } });
  });
  await act(async () => {
    fireEvent.keyDown(box, { key: "Enter" });
  });
}

const click = (name: string) =>
  act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });

test("approving drafts waits on the card, then goes through the Inbox's bulk approve", async () => {
  const drafts = [draft("d-1"), draft("d-2")];
  const refs: RefMap = new Map();
  buildContext(["inbox"], { inbox: drafts, wallets: [alpha] }, period, "2026-12-05", refs);
  const [first, second] = [...refs.keys()];
  const approved = spyOn(inboxApi, "approveInboxItems").mockResolvedValue(2);
  const { saved } = setup(`Approving both.\n<changes>\n{"op":"approve","ref":"${first}"}\n{"op":"approve","ref":"${second}"}\n</changes>`, drafts);
  await ask("approve these @inbox");

  await waitFor(() => expect(screen.getByText("2 changes wait for your confirmation:")).toBeDefined());
  expect(screen.getByText('Approve draft "RIDE d-1" on 2026-12-02 (100): record it as a transaction')).toBeDefined();
  expect(approved).not.toHaveBeenCalled();

  await click("Confirm");
  await waitFor(() => expect(saved.mock.calls.at(-1)?.[0].text).toStartWith("✓ Approve"));
  expect(approved.mock.calls).toEqual([[["d-1", "d-2"], null]]);
});

test("an import can go to the Inbox as drafts instead of being recorded", async () => {
  const sent = spyOn(inboxApi, "createInboxItems").mockResolvedValue(2);
  const created = spyOn(txApi, "createTransaction").mockResolvedValue({} as any);
  const { saved } = setup(
    `Adding 2 rows.\n<import wallet="Beta">\n2026-11-02 | EXPENSE | 50 | Food | Lunch\n2026-11-03 | INCOME | 100 | Salary | Pay\n</import>`,
  );
  await ask("import this @wallets");
  await waitFor(() => expect(screen.getByText("Add 2 transactions to Beta:")).toBeDefined());
  expect(screen.getByRole("button", { name: "Confirm" })).toBeDefined();

  await click("Send to Inbox");
  await waitFor(() => expect(saved.mock.calls.at(-1)?.[0].text).toBe("Sent 2 drafts for Beta to the Inbox. Approve them on the Inbox page."));
  expect(sent.mock.calls).toEqual([
    [
      [
        { date: "2026-11-02", type: "EXPENSE", amount: 50, category: "Food", description: "Lunch", wallet_id: "w-b" },
        { date: "2026-11-03", type: "INCOME", amount: 100, category: "Salary", description: "Pay", wallet_id: "w-b" },
      ],
      "MANUAL",
    ],
  ]);
  expect(created).not.toHaveBeenCalled();
  expect(screen.queryByText("Add 2 transactions to Beta:")).toBeNull();
});
