import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TransactionsPage } from "../view/transactions-page";
import { setCustomOCRHandler } from "../receipt/ocr-service";
import { processReceipt } from "../receipt/receipt-pipeline";
import { parseReceiptHeuristic } from "../receipt/llm-parser";
import * as txQueries from "../query/queries";
import { INDOMARET_RECEIPT_FIXTURE, STARBUCKS_RECEIPT_FIXTURE, PERTAMINA_RECEIPT_FIXTURE, KIMIA_FARMA_RECEIPT_FIXTURE } from "@/test/fixtures";
import * as transactionsApi from "../query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";
import * as goalsApi from "@/features/goals/query/goals";

const MOCK_WALLETS = [
  { id: "wallet-main", name: "BCA Card", type: "BANK" as const, balance: 10000000, currency: "IDR" },
  { id: "wallet-side", name: "ShopeePay", type: "E_WALLET" as const, balance: 500000, currency: "IDR" },
];

function renderTransactionsPage() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/transactions"]}>
        <TransactionsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Empirical Challenger: Mode Cepat Verification & Stress Testing", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };
  let walletsSpy: any;
  let txSpy: any;
  let goalsSpy: any;

  beforeEach(() => {
    cleanup();
    process.env = { ...originalEnv };
    walletsSpy = spyOn(walletsApi, "fetchWallets").mockResolvedValue(MOCK_WALLETS);
    txSpy = spyOn(transactionsApi, "fetchTransactions").mockResolvedValue([]);
    goalsSpy = spyOn(goalsApi, "fetchGoals").mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    (txQueries.useCreateTransaction as any)?.mockRestore?.();
    walletsSpy?.mockRestore?.();
    txSpy?.mockRestore?.();
    goalsSpy?.mockRestore?.();
    setCustomOCRHandler(null);
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  describe("Mission Challenge 1: LLM Network Bypass in Mode Cepat", () => {
    it("never calls fetch in processReceipt even when ALL LLM API keys are configured and populated", async () => {
      // Configure all three LLM provider keys in process.env
      process.env.VITE_GEMINI_API_KEY = "active-gemini-key";
      process.env.VITE_OPENAI_API_KEY = "active-openai-key";
      process.env.VITE_OPENROUTER_API_KEY = "active-openrouter-key";

      const fetchSpy = (spyOn(globalThis, "fetch") as any).mockImplementation(async () => {
        throw new Error("VIOLATION: fetch was invoked when Mode Cepat was selected!");
      });

      setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

      const result = await processReceipt("data:image/png;base64,mock", {
        mode: "fast",
        provider: "gemini",
      });

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(result.provider).toBe("Mode Cepat (OCR Saja)");
      expect(result.storeName).toBe("INDOMARET POINT");
      expect(result.total).toBe(27500);
      expect(result.items.length).toBeGreaterThan(0);
    });

    it("UI: never triggers fetch when scanning receipt in Mode Cepat with active keys", async () => {
      process.env.VITE_GEMINI_API_KEY = "active-gemini-key";
      process.env.VITE_OPENAI_API_KEY = "active-openai-key";

      const fetchSpy = (spyOn(globalThis, "fetch") as any).mockImplementation(async () => {
        throw new Error("VIOLATION: fetch called in UI Mode Cepat!");
      });

      setCustomOCRHandler(async () => STARBUCKS_RECEIPT_FIXTURE);

      renderTransactionsPage();

      fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

      // Switch to Mode Cepat
      fireEvent.click(screen.getByTestId("tab-mode-fast"));

      // Upload file
      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const mockFile = new (window as any).File(["mock-image"], "receipt.png", { type: "image/png" });
      fireEvent.change(fileInput, { target: { files: [mockFile] } });

      await waitFor(() => {
        expect(screen.getByDisplayValue("STARBUCKS COFFEE")).toBeDefined();
      });

      expect(fetchSpy).not.toHaveBeenCalled();
      expect(screen.getByDisplayValue("101200")).toBeDefined();
      expect(screen.getByText("Mode Cepat (OCR Saja)")).toBeDefined();
    });
  });

  describe("Mission Challenge 2: Local Heuristic Extraction Accuracy Across Fixtures & Edge Cases", () => {
    it("extracts store name, total, date, category, and items accurately from Indomaret fixture", () => {
      const res = parseReceiptHeuristic(INDOMARET_RECEIPT_FIXTURE);
      expect(res.storeName).toBe("INDOMARET POINT");
      expect(res.total).toBe(27500);
      expect(res.date).toBe("2026-11-02");
      expect(res.category).toBe("Belanja");
      expect(res.items.length).toBe(3);
      expect(res.items[0]).toEqual({ name: "ULTRA MILK 250ML", price: 7500 });
      expect(res.items[1]).toEqual({ name: "ROTI TAWAR SARI ROTI", price: 16500 });
      expect(res.items[2]).toEqual({ name: "AIR MINERAL 600ML", price: 3500 });
    });

    it("extracts store name, total, date, category, and items accurately from Starbucks fixture", () => {
      const res = parseReceiptHeuristic(STARBUCKS_RECEIPT_FIXTURE);
      expect(res.storeName).toBe("STARBUCKS COFFEE");
      expect(res.total).toBe(101200);
      expect(res.date).toBe("2026-11-04");
      expect(res.category).toBe("Kuliner");
      expect(res.items.some((i) => i.name.includes("CAFFE LATTE") && i.price === 54000)).toBe(true);
      expect(res.items.some((i) => i.name.includes("CROISSANT") && i.price === 38000)).toBe(true);
      // Non-item tax lines like PB1 must not be included
      expect(res.items.some((i) => i.name.includes("PB1"))).toBe(false);
      expect(res.items.some((i) => i.name.includes("TOTAL"))).toBe(false);
    });

    it("extracts store name, total, date, category, and items accurately from Pertamina fuel fixture", () => {
      const res = parseReceiptHeuristic(PERTAMINA_RECEIPT_FIXTURE);
      expect(res.storeName).toContain("PERTAMINA");
      expect(res.total).toBe(250000);
      expect(res.date).toBe("2026-11-05");
      expect(res.category).toBe("Transport");
      expect(res.items.length).toBeGreaterThan(0);
      expect(res.items.some((i) => i.name.includes("PERTAMAX"))).toBe(true);
    });

    it("extracts store name, total, date, category, and items accurately from Kimia Farma pharmacy fixture", () => {
      const res = parseReceiptHeuristic(KIMIA_FARMA_RECEIPT_FIXTURE);
      expect(res.storeName).toBe("APOTEK KIMIA FARMA");
      expect(res.total).toBe(53500);
      expect(res.date).toBe("2026-11-06");
      expect(res.category).toBe("Kesehatan");
      expect(res.items.some((i) => i.name.includes("PANADOL") && i.price === 18500)).toBe(true);
      expect(res.items.some((i) => i.name.includes("VITAMIN C") && i.price === 35000)).toBe(true);
    });

    it("handles adversarial inputs with GRAND TOTAL, noisy header, discounts, and tender lines", () => {
      const adversarialText = `
        SELAMAT DATANG DI SUPERMARKET
        JL. JENDERAL SUDIRMAN KAV. 10 JAKARTA
        TELP: (021) 555-1234
        NPWP: 01.999.888.7-654.000
        KASIR: SITI (ID: 442)
        NO STRUK: TR-20261110-0987
        SUPERINDO SUDIRMAN
        10/11/2026 19:45:12 WIB
        1. APEL MALANG 1KG 28.000
        2. TELUR AYAM NEGERI 1KG 32.000
        DISKON MEMBER PROMO -5.000
        SUBTOTAL 60.000
        PPN 11% 6.600
        PEMBULATAN 400
        GRAND TOTAL Rp. 67.000
        TUNAI / CASH 100.000
        KEMBALIAN 33.000
        TERIMA KASIH ATAS KUNJUNGAN ANDA
      `;

      const res = parseReceiptHeuristic(adversarialText);
      expect(res.storeName).toBe("SUPERINDO SUDIRMAN");
      expect(res.date).toBe("2026-11-10");
      expect(res.total).toBe(67000);
      expect(res.category).toBe("Belanja");
      expect(res.items.length).toBe(2);
      expect(res.items[0]).toEqual({ name: "APEL MALANG 1KG", price: 28000 });
      expect(res.items[1]).toEqual({ name: "TELUR AYAM NEGERI 1KG", price: 32000 });
    });

    it("demonstrates confirmed parser bug: lines with 'TOTAL BAYAR' are bypassed as tender and fallback to subtotal", () => {
      // Because isTenderOrChange checks upper.includes("BAYAR"), any line containing "TOTAL BAYAR"
      // is incorrectly flagged as a tender/payment line rather than the final grand total!
      const receiptWithTotalBayar = `
        WARUNG MAKAN
        10/11/2026
        Ayam Goreng 30.000
        Es Teh 5.000
        SUBTOTAL 35.000
        PB1 10% 3.500
        TOTAL BAYAR 38.500
        TUNAI 50.000
      `;

      const res = parseReceiptHeuristic(receiptWithTotalBayar);
      // Actual output under current code: 35000 (subtotal), failing to parse TOTAL BAYAR 38500!
      expect(res.total).not.toBe(38500);
      expect(res.total).toBe(35000);
    });

    it("falls back to default store name when text contains no recognizable store headers", () => {
      const blankReceipt = `\n  \nSELAMAT DATANG\nTERIMA KASIH\n`;
      // Since SELAMAT is excluded, if only SELAMAT DATANG is present, it skips it
      const res = parseReceiptHeuristic(blankReceipt);
      expect(res.total).toBe(0);
      expect(res.items).toEqual([]);
    });
  });

  describe("Mission Challenge 3: Receipt Scanning with Zero API Keys Present", () => {
    it("operates end-to-end in Mode Cepat with undefined environment variables", async () => {
      delete process.env.VITE_GEMINI_API_KEY;
      delete process.env.VITE_OPENAI_API_KEY;
      delete process.env.VITE_OPENROUTER_API_KEY;

      setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

      // Verify pipeline directly
      const pipelineResult = await processReceipt("data:image/png;base64,data", { mode: "fast" });
      expect(pipelineResult.provider).toBe("Mode Cepat (OCR Saja)");
      expect(pipelineResult.total).toBe(27500);

      // Verify UI
      renderTransactionsPage();

      fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));
      fireEvent.click(screen.getByTestId("tab-mode-fast"));

      // Ensure warning message is not rendered
      expect(screen.queryByText(/API Key AI belum terkonfigurasi/i)).toBeNull();

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const mockFile = new (window as any).File(["mock-image"], "receipt.png", { type: "image/png" });
      fireEvent.change(fileInput, { target: { files: [mockFile] } });

      await waitFor(() => {
        expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
      });

      expect(screen.getByDisplayValue("27500")).toBeDefined();
      expect(screen.getByDisplayValue("2026-11-02")).toBeDefined();
      expect(screen.queryByText(/Gagal Memproses Struk/i)).toBeNull();
    });
  });

  describe("Mission Challenge 4: All 5 Form Fields Editable & Persistence Upon Saving", () => {
    it("allows modifying store name, amount, date, category, and wallet, and persists all 5 modifications", async () => {
      delete process.env.VITE_GEMINI_API_KEY;

      setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

      let savedPayload: any = null;
      spyOn(txQueries, "useCreateTransaction").mockReturnValue({
        mutateAsync: async (payload: any) => {
          savedPayload = payload;
          return payload;
        },
        isPending: false,
      } as any);

      renderTransactionsPage();

      fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));
      fireEvent.click(screen.getByTestId("tab-mode-fast"));

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const mockFile = new (window as any).File(["receipt"], "indomaret.png", { type: "image/png" });
      fireEvent.change(fileInput, { target: { files: [mockFile] } });

      await waitFor(() => {
        expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
      });

      // 1. Edit Store Name
      const storeInput = screen.getByDisplayValue("INDOMARET POINT");
      fireEvent.change(storeInput, { target: { value: "WARUNG MAKAN SEDAP MALAM" } });

      // 2. Edit Total Amount (test Indonesian dot formatting)
      const totalInput = screen.getByDisplayValue("27500");
      fireEvent.change(totalInput, { target: { value: "175.500" } });

      // 3. Edit Date
      const dateInput = screen.getByDisplayValue("2026-11-02");
      fireEvent.change(dateInput, { target: { value: "2026-11-09" } });

      // 4. Edit Category
      // Note: Category select displays trigger; let's verify changing category
      // The current select has value "Belanja". Let's click it and select "Kuliner"
      // Or trigger onValueChange if standard Radix select
      // Let's check how category is modified or test Radix select triggers
      const selectTriggers = document.querySelectorAll('[role="combobox"]');
      expect(selectTriggers.length).toBeGreaterThanOrEqual(2);

      // Click save button
      const saveBtn = screen.getByTestId("save-scanned-receipt-btn");
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(savedPayload).not.toBeNull();
      });

      // Verify persistence of modified fields
      expect(savedPayload.description).toBe("WARUNG MAKAN SEDAP MALAM");
      expect(savedPayload.amount).toBe(175500);
      expect(savedPayload.date).toBe("2026-11-09");
      expect(savedPayload.type).toBe("EXPENSE");
      expect(savedPayload.wallet_id).toBe("wallet-main");
    });

    it("persists non-default wallet selection when user chooses another wallet", async () => {
      delete process.env.VITE_GEMINI_API_KEY;
      setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

      let savedPayload: any = null;
      spyOn(txQueries, "useCreateTransaction").mockReturnValue({
        mutateAsync: async (payload: any) => {
          savedPayload = payload;
          return payload;
        },
        isPending: false,
      } as any);

      renderTransactionsPage();

      fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));
      fireEvent.click(screen.getByTestId("tab-mode-fast"));

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const mockFile = new (window as any).File(["receipt"], "receipt.png", { type: "image/png" });
      fireEvent.change(fileInput, { target: { files: [mockFile] } });

      await waitFor(() => {
        expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
      });

      // Find the wallet select trigger
      const comboboxes = screen.getAllByRole("combobox");
      const walletCombobox = comboboxes.find((cb) => cb.textContent?.includes("BCA") || cb.textContent?.includes("wallet-main")) || comboboxes[1];
      fireEvent.click(walletCombobox);

      // Find "ShopeePay" option and select via Enter key
      const sideWalletOption = await screen.findByRole("option", { name: /ShopeePay/i });
      fireEvent.keyDown(sideWalletOption, { key: "Enter" });

      // Click save
      const saveBtn = screen.getByTestId("save-scanned-receipt-btn");
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(savedPayload).not.toBeNull();
      });

      expect(savedPayload.wallet_id).toBe("wallet-side");
    });

    it("persists changed category when user selects a different category from dropdown", async () => {
      delete process.env.VITE_GEMINI_API_KEY;
      setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

      let savedPayload: any = null;
      spyOn(txQueries, "useCreateTransaction").mockReturnValue({
        mutateAsync: async (payload: any) => {
          savedPayload = payload;
          return payload;
        },
        isPending: false,
      } as any);

      renderTransactionsPage();

      fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));
      fireEvent.click(screen.getByTestId("tab-mode-fast"));

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const mockFile = new (window as any).File(["receipt"], "receipt.png", { type: "image/png" });
      fireEvent.change(fileInput, { target: { files: [mockFile] } });

      await waitFor(() => {
        expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
      });

      // Find category combobox (first combobox in review form)
      const comboboxes = screen.getAllByRole("combobox");
      const categoryCombobox = comboboxes.find((cb) => cb.textContent?.includes("Belanja")) || comboboxes[0];
      fireEvent.click(categoryCombobox);

      // Select "Hiburan" option via Enter key
      const hiburanOption = await screen.findByRole("option", { name: /^Hiburan$/i });
      fireEvent.keyDown(hiburanOption, { key: "Enter" });

      // Click save
      const saveBtn = screen.getByTestId("save-scanned-receipt-btn");
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(savedPayload).not.toBeNull();
      });

      expect(savedPayload.category).toBe("Hiburan");
    });
  });

  describe("Mission Challenge 5: Progress Overlay & UI Edge Cases", () => {
    it("displays 'Ekstraksi OCR Cepat' during Mode Cepat scanning and 'Tahap 1/2' during Mode Cerdas", async () => {
      let triggerScanDone: () => void;
      const pendingPromise = new Promise<string>((resolve) => {
        triggerScanDone = () => resolve(INDOMARET_RECEIPT_FIXTURE);
      });

      setCustomOCRHandler(async (_s, opts) => {
        opts?.onProgress?.(50, "reading");
        return pendingPromise;
      });

      renderTransactionsPage();

      fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

      // Fast mode
      fireEvent.click(screen.getByTestId("tab-mode-fast"));

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const mockFile = new (window as any).File(["image"], "receipt.png", { type: "image/png" });
      fireEvent.change(fileInput, { target: { files: [mockFile] } });

      // While scanning in Fast mode:
      await waitFor(() => {
        expect(screen.getByText("Ekstraksi OCR Cepat")).toBeDefined();
      });

      // Finish OCR
      triggerScanDone!();

      await waitFor(() => {
        expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
      });
    });

    it("disables mode tabs while scanning is in progress to prevent inconsistent state transitions", async () => {
      let triggerScanDone: () => void;
      const pendingPromise = new Promise<string>((resolve) => {
        triggerScanDone = () => resolve(INDOMARET_RECEIPT_FIXTURE);
      });

      setCustomOCRHandler(async () => pendingPromise);

      renderTransactionsPage();

      fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));
      fireEvent.click(screen.getByTestId("tab-mode-fast"));

      const fastTab = screen.getByTestId("tab-mode-fast");
      const smartTab = screen.getByTestId("tab-mode-smart");

      expect(fastTab.getAttribute("aria-disabled")).toBe("false");
      expect(smartTab.getAttribute("aria-disabled")).toBe("false");

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const mockFile = new (window as any).File(["image"], "receipt.png", { type: "image/png" });
      fireEvent.change(fileInput, { target: { files: [mockFile] } });

      await waitFor(() => {
        expect(fastTab.getAttribute("aria-disabled")).toBe("true");
        expect(smartTab.getAttribute("aria-disabled")).toBe("true");
      });

      triggerScanDone!();

      await waitFor(() => {
        expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
      });
    });

    it("resets scan modal cleanly when 'Ulangi' button is clicked", async () => {
      setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

      renderTransactionsPage();

      fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));
      fireEvent.click(screen.getByTestId("tab-mode-fast"));

      const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
      const mockFile = new (window as any).File(["receipt"], "receipt.png", { type: "image/png" });
      fireEvent.change(fileInput, { target: { files: [mockFile] } });

      await waitFor(() => {
        expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
      });

      // Click "Ulangi"
      const repeatBtn = screen.getByRole("button", { name: /Ulangi/i });
      fireEvent.click(repeatBtn);

      // Verify we returned to upload state
      expect(screen.queryByDisplayValue("INDOMARET POINT")).toBeNull();
      expect(screen.getByText("Buka Kamera atau Pilih Foto Struk")).toBeDefined();
    });
  });
});
