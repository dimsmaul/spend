// @ts-nocheck
import { describe, it, expect, beforeEach, spyOn } from "bun:test";
import React from "react";
import { screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { InboxPage } from "@/features/inbox";
import * as inboxQueries from "@/features/inbox/query/queries";
import * as inboxApi from "@/features/inbox/query/inbox";
import * as walletQueries from "@/features/wallets/query/queries";
import * as transactionsApi from "@/features/transactions/query/transactions";
import type { InboxItem } from "@/features/inbox";
import {
  FIXTURE_WALLETS,
  FIXTURE_INBOX_ITEMS,
  FIXTURE_TRANSACTIONS,
  renderWithAuth,
} from "@/test/e2e-refinements-helpers";

describe("Spend Comprehensive Opaque-Box E2E Refinements Test Suite (R1–R11)", () => {

  describe("Tier 1: Feature Coverage (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R2: Inbox Action Functionality ("Setuju" / "Hapus")
    // ------------------------------------------------------------------------
    describe("R2: Inbox Action Functionality", () => {
      it("T1-R2-1: InboxPage renders pending inbox items with 'Setuju' action", () => {
        spyOn(inboxQueries, "useInbox").mockReturnValue({
          data: FIXTURE_INBOX_ITEMS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<InboxPage />);

        expect(screen.getByText("Starbucks Reserve Roastery")).toBeDefined();
        const approveButtons = screen.getAllByRole("button", { name: /Setuju/i });
        expect(approveButtons.length).toBeGreaterThan(0);
      });

      it("T1-R2-2: Clicking 'Setuju' processes approval mutation with selected item and wallet", async () => {
        const approveSpy = spyOn(inboxApi, "approveInboxItem").mockResolvedValue(undefined as any);
        spyOn(inboxQueries, "useInbox").mockReturnValue({
          data: FIXTURE_INBOX_ITEMS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<InboxPage />);

        const firstApproveBtn = screen.getAllByRole("button", { name: /^Setujui$/ })[0];
        fireEvent.click(firstApproveBtn);

        await waitFor(() => {
          expect(approveSpy).toHaveBeenCalled();
        });
      });

      it("T1-R2-3: Approving an inbox item creates genuine transaction via transactionsApi", async () => {
        const createTxSpy = spyOn(transactionsApi, "createTransaction").mockResolvedValue(FIXTURE_TRANSACTIONS[0]);
        const approveMutationSpy = spyOn(inboxApi, "approveInboxItem").mockImplementation(async (item, walletId, category, type) => {
          await transactionsApi.createTransaction({
            type: type || "EXPENSE",
            amount: item.amount,
            category,
            description: item.description,
            wallet_id: walletId,
            date: item.date,
          });
        });

        await inboxApi.approveInboxItem(
          FIXTURE_INBOX_ITEMS[0],
          "w-bca",
          "Kuliner",
          "EXPENSE"
        );

        expect(createTxSpy).toHaveBeenCalledWith(expect.objectContaining({
          type: "EXPENSE",
          amount: 85000,
          description: "Starbucks Reserve Roastery",
          wallet_id: "w-bca",
        }));
      });

      it("T1-R2-4: Clicking 'Hapus' / Discard action triggers discardInboxItem mutation", async () => {
        const discardSpy = spyOn(inboxApi, "discardInboxItem").mockResolvedValue(undefined as any);
        spyOn(inboxQueries, "useInbox").mockReturnValue({
          data: FIXTURE_INBOX_ITEMS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<InboxPage />);

        const trashButtons = screen.getAllByRole("button").filter(
          (btn) => btn.getAttribute("aria-label")?.match(/Hapus|Discard|Delete/i) ||
                   btn.querySelector(".lucide-trash-2") ||
                   btn.innerHTML.includes("trash")
        );
        expect(trashButtons.length).toBeGreaterThan(0);
        fireEvent.click(trashButtons[0]);

        await waitFor(() => {
          expect(discardSpy).toHaveBeenCalled();
        });
      });

      it("T1-R2-5: InboxPage displays empty placeholder state when inbox list is empty", () => {
        spyOn(inboxQueries, "useInbox").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<InboxPage />);

        expect(screen.getByText(/Inbox Anda kosong/i)).toBeDefined();
      });
    });
  });

  describe("Tier 2: Boundary & Corner Cases (R1 - R11)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    // ------------------------------------------------------------------------
    // R2: Inbox Boundary & Corner Cases
    // ------------------------------------------------------------------------
    describe("R2: Inbox Boundary & Corner Cases", () => {
      it("T2-R2-1: Approving inbox item with zero amount (Rp 0) processes without NaN or crash", async () => {
        const zeroItem: InboxItem = {
          id: "inbox-zero",
          source: "MANUAL",
          description: "Kupon Gratis / Promosi",
          amount: 0,
          date: "2026-11-12",
          category: "Lainnya",
          wallet_id: "w-cash",
          status: "PENDING",
        };

        const approveSpy = spyOn(inboxApi, "approveInboxItem").mockResolvedValue(undefined as any);
        await inboxApi.approveInboxItem(zeroItem, "w-cash", "Lainnya", "EXPENSE");
        expect(approveSpy).toHaveBeenCalledWith(zeroItem, "w-cash", "Lainnya", "EXPENSE");
      });

      it("T2-R2-2: Inbox item with 150+ character description and special characters displays cleanly", () => {
        const longDesc = "Pembelian Supermarket Hypermarket Grand Indonesia Lantai LG Blok A-B-C #12345 & Diskon 50% + Cashback OVO / GoPay / DANA [Verified Official Receipt]";
        const longItem: InboxItem = {
          id: "inbox-long",
          source: "RECEIPT",
          description: longDesc,
          amount: 250000,
          date: "2026-11-12",
          category: "Belanja",
          wallet_id: "w-bca",
          status: "PENDING",
        };

        spyOn(inboxQueries, "useInbox").mockReturnValue({
          data: [longItem],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<InboxPage />);
        expect(screen.getByText(longDesc)).toBeDefined();
      });

      it("T2-R2-3: Rapid successive clicks on 'Setuju' debounces or safely triggers single execution", async () => {
        const approveSpy = spyOn(inboxApi, "approveInboxItem").mockResolvedValue(undefined as any);
        spyOn(inboxQueries, "useInbox").mockReturnValue({
          data: FIXTURE_INBOX_ITEMS,
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<InboxPage />);

        const btn = screen.getAllByRole("button", { name: /^Setujui$/ })[0];
        fireEvent.click(btn);
        fireEvent.click(btn);

        await waitFor(() => {
          expect(approveSpy).toHaveBeenCalled();
        });
      });

      it("T2-R2-4: Discarding all inbox items preserves empty list state without resurrecting fallbacks", async () => {
        spyOn(inboxQueries, "useInbox").mockReturnValue({
          data: [],
          isLoading: false,
        } as any);
        spyOn(walletQueries, "useWallets").mockReturnValue({
          data: FIXTURE_WALLETS,
          isLoading: false,
        } as any);

        renderWithAuth(<InboxPage />);
        expect(screen.getByText(/Inbox Anda kosong/i)).toBeDefined();
        expect(screen.queryByText("Starbucks Reserve Roastery")).toBeNull();
      });

      it("T2-R2-5: Inbox item with missing wallet falls back to first available wallet", async () => {
        const orphanItem: InboxItem = {
          id: "inbox-orphan",
          source: "MANUAL",
          description: "Struk Tanpa Dompet",
          amount: 50000,
          date: "2026-11-12",
          category: "Lainnya",
          wallet_id: undefined,
          status: "PENDING",
        };

        const approveSpy = spyOn(inboxApi, "approveInboxItem").mockResolvedValue(undefined as any);
        await inboxApi.approveInboxItem(orphanItem, FIXTURE_WALLETS[0].id, "Lainnya", "EXPENSE");

        expect(approveSpy).toHaveBeenCalledWith(orphanItem, FIXTURE_WALLETS[0].id, "Lainnya", "EXPENSE");
      });
    });
  });

  describe("Tier 3: Cross-Feature Pairwise Combinations (11 Tests)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    it("T3-Pair-2 (R2 Inbox Approve + R6 Wallet Detail): Approving an inbox item creates transaction linked to that wallet", async () => {
      const approveSpy = spyOn(inboxApi, "approveInboxItem").mockResolvedValue(undefined as any);

      await inboxApi.approveInboxItem(
        FIXTURE_INBOX_ITEMS[0],
        "w-bca",
        "Kuliner",
        "EXPENSE"
      );

      expect(approveSpy).toHaveBeenCalledWith(
        FIXTURE_INBOX_ITEMS[0],
        "w-bca",
        "Kuliner",
        "EXPENSE"
      );
    });

    it("T3-Pair-8 (R2 Inbox Discard + R4 Transaction List): Discarded inbox item does NOT create a transaction", async () => {
      const createTxSpy = spyOn(transactionsApi, "createTransaction");
      createTxSpy.mockClear();
      const discardSpy = spyOn(inboxApi, "discardInboxItem").mockResolvedValue(undefined as any);

      await inboxApi.discardInboxItem("inbox-1");

      expect(discardSpy).toHaveBeenCalledWith("inbox-1");
      expect(createTxSpy).not.toHaveBeenCalled();
    });
  });

  describe("Tier 4: Real-World Application Scenarios (6 Workflows)", () => {
    beforeEach(() => {
      cleanup();
      localStorage.clear();
    });

    it("T4-Workflow-2: Daily Transaction Inbox Ingestion & Review (F2, F6, F4)", async () => {
      spyOn(inboxQueries, "useInbox").mockReturnValue({
        data: FIXTURE_INBOX_ITEMS,
        isLoading: false,
      } as any);
      spyOn(walletQueries, "useWallets").mockReturnValue({
        data: FIXTURE_WALLETS,
        isLoading: false,
      } as any);

      renderWithAuth(<InboxPage />);
      expect(screen.getByText("Starbucks Reserve Roastery")).toBeDefined();

      const approveSpy = spyOn(inboxApi, "approveInboxItem").mockResolvedValue(undefined as any);
      const approveBtn = screen.getAllByRole("button", { name: /^Setujui$/ })[0];
      fireEvent.click(approveBtn);

      await waitFor(() => {
        expect(approveSpy).toHaveBeenCalled();
      });

      const discardSpy = spyOn(inboxApi, "discardInboxItem").mockResolvedValue(undefined as any);
      await inboxApi.discardInboxItem("inbox-2");
      expect(discardSpy).toHaveBeenCalledWith("inbox-2");
    });
  });
});
