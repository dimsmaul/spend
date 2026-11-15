import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TransactionsPage } from "../view/transactions-page";
import { setCustomOCRHandler } from "../receipt/ocr-service";
import { I18nProvider } from "@/i18n";
import { INDOMARET_RECEIPT_FIXTURE } from "@/test/fixtures";
import * as transactionsApi from "../query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as goalsApi from "@/features/goals/query/goals";
import { openRowAction } from "@/test/rowMenu";

const WALLETS: any[] = [
  { id: "w1", name: "BCA", type: "BANK", balance: 1000000, currency: "IDR", goal_ids: [] },
];
const TXS: any[] = [
  {
    id: "tx-1",
    type: "EXPENSE",
    amount: 50000,
    category: "Kuliner",
    description: "Kopi",
    date: "2026-11-08",
    wallet_id: "w1",
    wallet_name: "BCA",
    goal_id: null,
    goal_name: null,
  },
];

function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={["/transactions"]}>
        <I18nProvider initialLocale="id">
          <TransactionsPage />
        </I18nProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("TransactionsPage: repeated clicks fire the request only once", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };
  let release!: () => void;
  let gate: Promise<void>;

  beforeEach(() => {
    cleanup();
    gate = new Promise<void>((resolve) => (release = resolve));
    spyOn(walletsApi, "fetchWallets").mockResolvedValue(JSON.parse(JSON.stringify(WALLETS)));
    spyOn(goalsApi, "fetchGoals").mockResolvedValue([]);
    spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(JSON.parse(JSON.stringify(TXS)));
  });

  afterEach(() => {
    cleanup();
    setCustomOCRHandler(null);
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it("edit dialog: submitting 3 times while the update is pending calls updateTransaction once", async () => {
    const updateSpy = spyOn(transactionsApi, "updateTransaction").mockImplementation(async (p: any) => {
      await gate;
      return { ...TXS[0], ...p } as any;
    });
    setup();
    fireEvent.click(await screen.findByTestId("tx-row-tx-1"));
    const form = (await screen.findByTestId("save-edit-tx-btn")).closest("form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(updateSpy).toHaveBeenCalled());
    release();
    // boolean compare: a failed toBeNull() on a DOM node makes Bun print the whole tree and segfault
    await waitFor(() => expect(screen.queryByTestId("save-edit-tx-btn") === null).toBe(true));
    expect(updateSpy).toHaveBeenCalledTimes(1);
  });

  it("delete button: clicking 3 times while the delete is pending calls deleteTransaction once", async () => {
    const deleteSpy = spyOn(transactionsApi, "deleteTransaction").mockImplementation(async () => {
      await gate;
    });
    setup();
    await screen.findByTestId("tx-row-tx-1");
    // three attempts through the "..." menu while the first delete is still pending
    await openRowAction("tx-1", "delete");
    await openRowAction("tx-1", "delete");
    await openRowAction("tx-1", "delete");
    await waitFor(() => expect(deleteSpy).toHaveBeenCalled());
    release();
    await waitFor(() => expect(screen.queryByTestId("tx-delete-tx-1") === null).toBe(true));
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });

  it("different rows run at once: deleting tx 1 disables only its own button and does not block tx 2", async () => {
    spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(
      JSON.parse(JSON.stringify([TXS[0], { ...TXS[0], id: "tx-2", description: "Teh" }]))
    );
    const deleteSpy = spyOn(transactionsApi, "deleteTransaction").mockImplementation(async () => {
      await gate;
    });
    setup();
    await screen.findByTestId("tx-row-tx-2");
    await openRowAction("tx-1", "delete");
    await openRowAction("tx-1", "delete"); // same row again while pending: ignored
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledTimes(1));
    await openRowAction("tx-2", "delete"); // another row is not blocked
    await waitFor(() => expect(deleteSpy).toHaveBeenCalledTimes(2));
    release();
    await new Promise((r) => setTimeout(r, 20));
    expect(deleteSpy).toHaveBeenCalledTimes(2);
  });

  it("scan review: submitting 3 times while the save is pending calls createTransaction once", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);
    globalThis.fetch = (async (url: string) => {
      if (String(url).includes("generativelanguage.googleapis.com")) {
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        storeName: "ALFAMART TEBET",
                        date: "2026-11-03",
                        total: 45000,
                        items: [{ name: "Snack", price: 45000 }],
                        category: "Belanja",
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }
      return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
    }) as any;
    const createSpy = spyOn(transactionsApi, "createTransaction").mockImplementation(async (p: any) => {
      await gate;
      return { id: "new", ...p, wallet_name: "BCA", goal_name: null };
    });

    setup();
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });
    await waitFor(() => expect(screen.getByDisplayValue("ALFAMART TEBET")).toBeDefined());

    const form = document.getElementById("scan-review-form")!;
    fireEvent.submit(form);
    fireEvent.submit(form);
    fireEvent.submit(form);
    await waitFor(() => expect(createSpy).toHaveBeenCalled());
    release();
    await waitFor(() => expect(screen.queryByTestId("save-scanned-receipt-btn") === null).toBe(true));
    expect(createSpy).toHaveBeenCalledTimes(1);
  });
});
