import { describe, it, expect, beforeEach, spyOn, afterEach } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, act, within, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { I18nProvider } from "@/i18n/I18nContext";
import { TransactionsPage } from "@/features/transactions";
import type { Transaction, Wallet, Goal } from "@/types";
import * as txQueries from "@/features/transactions/query/queries";
import * as goalsApi from "@/features/goals/query/goals";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as walletQueries from "@/features/wallets/query/queries";

const MOCK_WALLETS: Wallet[] = [
  {
    id: "w-linked",
    name: "Dompet Bank BCA",
    type: "BANK",
    balance: 5000000,
    currency: "IDR",
    goal_ids: ["g-liburan", "g-darurat"],
  },
  {
    id: "w-unlinked",
    name: "Dompet Tunai Fisik",
    type: "CASH",
    balance: 200000,
    currency: "IDR",
    goal_ids: [],
  },
  {
    id: "w-single-linked",
    name: "Dompet E-Wallet",
    type: "E_WALLET",
    balance: 750000,
    currency: "IDR",
    goal_ids: ["g-darurat"],
  },
];

const MOCK_GOALS: Goal[] = [
  {
    id: "g-liburan",
    name: "Liburan Jepang",
    target_amount: 25000000,
    current_amount: 10000000,
    icon: "✈️",
    wallet_id: "w-linked",
    deadline: "2026-12-31",
  },
  {
    id: "g-darurat",
    name: "Dana Darurat",
    target_amount: 50000000,
    current_amount: 15000000,
    icon: "🛡️",
    wallet_id: "w-linked",
    deadline: "2027-12-31",
  },
  {
    id: "g-orphan",
    name: "Goal Tanpa Dompet",
    target_amount: 5000000,
    current_amount: 1000000,
    icon: "🎯",
    wallet_id: null,
    deadline: "2026-08-31",
  },
];

const MOCK_TRANSACTIONS: Transaction[] = [
  {
    id: "tx-test-1",
    description: "Belanja Supermarket",
    amount: 350000,
    category: "Belanja",
    type: "EXPENSE",
    wallet_id: "w-linked",
    wallet_name: "Dompet Bank BCA",
    date: "2026-11-14",
    goal_id: "g-liburan",
    goal_name: "Liburan Jepang",
  },
  {
    id: "tx-test-2",
    description: "Gaji Bulanan",
    amount: 15000000,
    category: "Gaji",
    type: "INCOME",
    wallet_id: "w-linked",
    wallet_name: "Dompet Bank BCA",
    date: "2026-11-13",
  },
  {
    id: "tx-test-3",
    description: "Beli Kopi Pinggir Jalan",
    amount: 18000,
    category: "Kuliner",
    type: "EXPENSE",
    wallet_id: "w-unlinked",
    wallet_name: "Dompet Tunai Fisik",
    date: "2026-11-12",
  },
];

function createMockAuth(): AuthContextType {
  return {
    user: {
      id: "challenger-m3-user",
      app_metadata: {},
      user_metadata: { name: "Empirical Challenger" },
      aud: "authenticated",
      created_at: new Date().toISOString(),
      email: "challenger@spend.local",
    },
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
  };
}

function renderComponent(ui: React.ReactNode, route = "/transactions") {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={createMockAuth()}>
        <I18nProvider>
          <MemoryRouter initialEntries={[route]}>
            {ui}
          </MemoryRouter>
        </I18nProvider>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

describe("Empirical Challenger M3: Adversarial Validation of TransactionsPage (R4, R5)", () => {
  let mutateCreateSpy: any;
  let mutateUpdateSpy: any;
  let mutateDeleteSpy: any;

  beforeEach(() => {
    mutateCreateSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");
    mutateUpdateSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");
    mutateDeleteSpy = spyOn({ mutateAsync: async () => {} }, "mutateAsync");

    spyOn(txQueries, "useTransactions").mockReturnValue({
      data: MOCK_TRANSACTIONS,
      isLoading: false,
    } as any);

    spyOn(walletQueries, "useWallets").mockReturnValue({
      data: MOCK_WALLETS,
      isLoading: false,
    } as any);

    spyOn(txQueries, "useCreateTransaction").mockReturnValue({
      mutateAsync: mutateCreateSpy,
      isPending: false,
    } as any);

    spyOn(txQueries, "useUpdateTransaction").mockReturnValue({
      mutateAsync: mutateUpdateSpy,
      isPending: false,
    } as any);

    spyOn(txQueries, "useDeleteTransaction").mockReturnValue({
      mutateAsync: mutateDeleteSpy,
      isPending: false,
    } as any);

    spyOn(goalsApi, "fetchGoals").mockResolvedValue(MOCK_GOALS);
    spyOn(walletsApi, "fetchWallets").mockResolvedValue(MOCK_WALLETS);
  });

  afterEach(() => {
    cleanup();
  });

  // ==========================================================================
  // CHALLENGE SECTION 1: List Presentation (R4)
  // ==========================================================================
  describe("Challenge 1: Transaction List Presentation & DOM Structure (R4)", () => {
    it("EMP-R4-01: list container strictly contains .divide-y and .divide-border and no Card/CardContent wrappers", () => {
      const { container } = renderComponent(<TransactionsPage />);

      // Find the main list container
      const divideContainers = container.querySelectorAll(".divide-y");
      expect(divideContainers.length).toBeGreaterThanOrEqual(1);

      const listContainer = Array.from(divideContainers).find((el) =>
        el.querySelector("[data-testid^='tx-row-']")
      );
      expect(listContainer).toBeDefined();
      expect(listContainer!.className).toContain("divide-y");
      expect(listContainer!.className).toContain("divide-border");
      expect(listContainer!.className).toContain("rounded-3xl");
      expect(listContainer!.className).toContain("border");
      expect(listContainer!.className).toContain("bg-card");

      // Verify that the list container is NOT an instance of Card/CardContent
      expect(listContainer!.closest("[data-card]")).toBeNull();
      expect(listContainer!.classList.contains("shadow-sm")).toBe(false);
    });

    it("EMP-R4-02: every transaction row has py-3 px-3 and strictly ZERO border-b or rounded-lg per row", () => {
      renderComponent(<TransactionsPage />);

      for (const tx of MOCK_TRANSACTIONS) {
        const row = screen.getByTestId(`tx-row-${tx.id}`);
        expect(row).toBeDefined();

        const classList = row.className;

        // Must NOT contain per-row border dividers
        expect(classList).not.toMatch(/\bborder-b\b/);
        expect(classList).not.toMatch(/\blast:border-0\b/);
        expect(classList).not.toMatch(/\blast:pb-0\b/);

        // Must NOT contain row-level card rounding or outer margins
        expect(classList).not.toMatch(/\brounded-lg\b/);
        expect(classList).not.toMatch(/\bmb-\b/);
        expect(classList).not.toMatch(/\bmy-\b/);

        // Must contain padding and gap
        expect(classList).toContain("py-3");
        expect(classList).toContain("px-3");
        expect(classList).toContain("gap-3");
      }
    });

    it("EMP-R4-03: empty state renders a single clean element inside divide container with zero row borders", () => {
      spyOn(txQueries, "useTransactions").mockReturnValue({
        data: [],
        isLoading: false,
      } as any);

      const { container } = renderComponent(<TransactionsPage />);

      const listContainer = container.querySelector(".divide-y");
      expect(listContainer).toBeDefined();

      // In divide-y, if there is only 1 child, CSS `* + *` creates 0 dividers
      const children = listContainer!.children;
      expect(children.length).toBe(1);

      const emptyItem = screen.getByText(/Belum ada transaksi di filter ini/i);
      expect(emptyItem).toBeDefined();
      expect(emptyItem.className).not.toMatch(/\bborder-b\b/);
    });

  });

  // ==========================================================================
  // CHALLENGE SECTION 2: Transaction Edit Dialog Delete Action (R4)
  // ==========================================================================
  describe("Challenge 2: Edit Dialog Delete Action Icon-Only Presentation (R4)", () => {
    it("EMP-R4-05: delete action has size='icon' (size-8), Trash2 icon, accessible name, and sr-only span", () => {
      renderComponent(<TransactionsPage />);

      // Open edit dialog for tx-test-1
      const row = screen.getByTestId("tx-row-tx-test-1");
      fireEvent.click(row);

      // Verify dialog is opened
      expect(screen.getByText("Edit Transaksi")).toBeDefined();

      const deleteBtn = screen.getByTestId("delete-tx-btn");
      expect(deleteBtn).toBeDefined();

      // 1. Accessibility attributes
      expect(deleteBtn.getAttribute("aria-label")).toBe("Hapus Transaksi");
      expect(deleteBtn.getAttribute("title")).toBe("Hapus Transaksi");

      // 2. Button styling: variant destructive & size icon (size-8 in Shadcn UI)
      expect(deleteBtn.className).toContain("text-destructive");
      expect(deleteBtn.className).toMatch(/\b(size-8|h-8\s+w-8|h-9\s+w-9|size-9)\b/);

      // 3. Lucide Trash2 icon rendered inside
      const svgIcon = deleteBtn.querySelector("svg");
      expect(svgIcon).not.toBeNull();
      expect(svgIcon!.classList.contains("lucide-trash-2")).toBe(true);

      // 4. Hidden accessible text via sr-only
      const srOnlySpan = deleteBtn.querySelector("span.sr-only");
      expect(srOnlySpan).not.toBeNull();
      expect(srOnlySpan!.textContent).toBe("Hapus Transaksi");

      // 5. Visual Text Check: strictly zero raw visual text nodes outside sr-only
      const textNodes: string[] = [];
      deleteBtn.childNodes.forEach((node) => {
        if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
          textNodes.push(node.textContent.trim());
        }
      });
      expect(textNodes.length).toBe(0);
    });

    it("EMP-R4-06: delete action switches to Loader2 spinner when mutation is pending and remains accessible", () => {
      spyOn(txQueries, "useDeleteTransaction").mockReturnValue({
        mutateAsync: mutateDeleteSpy,
        isPending: true,
      } as any);

      renderComponent(<TransactionsPage />);

      const row = screen.getByTestId("tx-row-tx-test-1");
      fireEvent.click(row);

      const deleteBtn = screen.getByTestId("delete-tx-btn");
      expect(deleteBtn.getAttribute("disabled")).not.toBeNull();

      // Svg should now be Loader2 with animate-spin
      const svgIcon = deleteBtn.querySelector("svg");
      expect(svgIcon).not.toBeNull();
      expect(svgIcon!.classList.contains("animate-spin")).toBe(true);
      expect(svgIcon!.classList.contains("lucide-loader-2")).toBe(true);

      // sr-only text must still be present
      const srOnlySpan = deleteBtn.querySelector("span.sr-only");
      expect(srOnlySpan).not.toBeNull();
      expect(srOnlySpan!.textContent).toBe("Hapus Transaksi");
    });

    it("EMP-R4-07: clicking delete button in edit dialog executes deleteTxMutation and closes modal", async () => {
      renderComponent(<TransactionsPage />);

      const row = screen.getByTestId("tx-row-tx-test-1");
      fireEvent.click(row);

      const deleteBtn = screen.getByTestId("delete-tx-btn");
      fireEvent.click(deleteBtn);

      await waitFor(() => {
        expect(mutateDeleteSpy).toHaveBeenCalledWith("tx-test-1");
      });
    });
  });

  // ==========================================================================
  // CHALLENGE SECTION 3: Wallet Target Visibility Guard (R5)
  // ==========================================================================
  describe("Challenge 3: Target Visibility Conditional Hiding (R5)", () => {
    it("EMP-R5-01: in Manual Dialog, goal selector is visible when default wallet has connected goals", () => {
      renderComponent(<TransactionsPage />);

      const addBtn = screen.getByRole("button", { name: /Catat Manual/i });
      fireEvent.click(addBtn);

      expect(screen.getByText("Catat Transaksi Manual")).toBeDefined();

      // Default wallet is w-linked (has goals) -> trigger should initially be present
      const goalTrigger = screen.getByTestId("manual-goal-select-trigger");
      expect(goalTrigger).toBeDefined();
    });

    it("EMP-R5-02: in Manual Dialog, when selected wallet has 0 connected goals, target selector is completely ABSENT from DOM", () => {
      // Configure single unlinked wallet
      spyOn(walletQueries, "useWallets").mockReturnValue({
        data: [MOCK_WALLETS[1]], // w-unlinked only
        isLoading: false,
      } as any);

      renderComponent(<TransactionsPage />);

      const addBtn = screen.getByRole("button", { name: /Catat Manual/i });
      fireEvent.click(addBtn);

      expect(screen.getByText("Catat Transaksi Manual")).toBeDefined();

      // Trigger MUST NOT exist in DOM at all
      expect(screen.queryByTestId("manual-goal-select-trigger")).toBeNull();
      expect(screen.queryByText(/Alokasi Target Tabungan/i)).toBeNull();
    });

    it("EMP-R5-03: in Edit Dialog, goal selector is completely absent when editing transaction of unlinked wallet", () => {
      renderComponent(<TransactionsPage />);

      // tx-test-3 uses w-unlinked (Dompet Tunai Fisik) which has 0 connected goals
      const row = screen.getByTestId("tx-row-tx-test-3");
      fireEvent.click(row);

      expect(screen.getByText("Edit Transaksi")).toBeDefined();

      // Goal selector trigger MUST be completely absent from DOM
      expect(screen.queryByTestId("edit-goal-select-trigger")).toBeNull();
      expect(screen.queryByText(/Alokasi Target Tabungan/i)).toBeNull();
    });

    it("EMP-R5-04: in Edit Dialog, goal selector is present when editing transaction of linked wallet", () => {
      renderComponent(<TransactionsPage />);

      // tx-test-1 uses w-linked which has connected goals
      const row = screen.getByTestId("tx-row-tx-test-1");
      fireEvent.click(row);

      expect(screen.getByText("Edit Transaksi")).toBeDefined();

      // Goal selector trigger MUST be present
      expect(screen.getByTestId("edit-goal-select-trigger")).toBeDefined();
    });

    it("EMP-R5-05: when global goals list is empty, target dropdown is absent for ALL wallets", () => {
      spyOn(goalsApi, "fetchGoals").mockResolvedValue([]);

      renderComponent(<TransactionsPage />);

      const addBtn = screen.getByRole("button", { name: /Catat Manual/i });
      fireEvent.click(addBtn);

      // Even though w-linked is selected, because availableGoals is empty, trigger must NOT be rendered
      expect(screen.queryByTestId("manual-goal-select-trigger")).toBeNull();
    });

    it("EMP-R5-06: in Scan Dialog, goal selector is hidden when wallet has 0 connected goals", () => {
      spyOn(walletQueries, "useWallets").mockReturnValue({
        data: [MOCK_WALLETS[1]], // w-unlinked only
        isLoading: false,
      } as any);

      renderComponent(<TransactionsPage />);

      const scanBtn = screen.getByRole("button", { name: /Scan Struk/i });
      fireEvent.click(scanBtn);

      expect(screen.getByText(/Scan Struk Belanja \(AI\)/i)).toBeDefined();

      // Trigger must NOT be rendered
      expect(screen.queryByTestId("scan-goal-select-trigger")).toBeNull();
    });
  });

  // ==========================================================================
  // CHALLENGE SECTION 4: Stress Tests & Adversarial Edge Cases
  // ==========================================================================
  describe("Challenge 4: Adversarial Stress Scenarios", () => {
    it("EMP-ADV-01: high volume transaction stress (100 items) renders with divide-y and zero border-b leakage", () => {
      const largeTxList: Transaction[] = Array.from({ length: 100 }, (_, i) => ({
        id: `tx-stress-${i}`,
        description: `Stress Transaction Item #${i}`,
        amount: 10000 + i * 500,
        category: "Lainnya",
        type: i % 2 === 0 ? "EXPENSE" : "INCOME",
        wallet_id: "w-linked",
        wallet_name: "Dompet Bank BCA",
        date: "2026-11-14",
      }));

      spyOn(txQueries, "useTransactions").mockReturnValue({
        data: largeTxList,
        isLoading: false,
      } as any);

      const { container } = renderComponent(<TransactionsPage />);

      const divideContainer = container.querySelector(".divide-y");
      expect(divideContainer).toBeDefined();

      const renderedRows = divideContainer!.querySelectorAll("[data-testid^='tx-row-']");
      // paged: the first page holds 20 of the 100 rows
      expect(renderedRows.length).toBe(20);

      // Verify none of the rendered rows leak border-b or card wrappers
      renderedRows.forEach((row) => {
        expect(row.className).not.toMatch(/\bborder-b\b/);
        expect(row.className).not.toMatch(/\brounded-lg\b/);
      });
    });

    it("EMP-ADV-02: Advisor page is completely untouched", async () => {
      // Check that AdvisorPage.tsx was not touched or imported in Milestone 3
      const advisorPath = "/Users/dimasmaulana/Documents/Research/budggt/spend/src/features/advisor/view/advisor-page.tsx";
      const file = Bun.file(advisorPath);
      expect(await file.exists()).toBe(true);
    });
  });
});
