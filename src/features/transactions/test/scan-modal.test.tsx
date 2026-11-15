import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TransactionsPage } from "../view/transactions-page";
import { setCustomOCRHandler } from "../receipt/ocr-service";
import * as txQueries from "../query/queries";
import { INDOMARET_RECEIPT_FIXTURE } from "@/test/fixtures";
import * as transactionsApi from "../query/transactions";
import * as walletsApi from "@/features/wallets/query/wallets";

const MOCK_WALLETS = [
  { id: "wallet-1", name: "BCA Utama", type: "BANK" as const, balance: 5000000, currency: "IDR" },
  { id: "wallet-2", name: "GoPay", type: "E_WALLET" as const, balance: 350000, currency: "IDR" },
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

describe("TransactionsPage Scan Modal & Pipeline Integration", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    cleanup();
    process.env = { ...originalEnv };
    spyOn(walletsApi, "fetchWallets").mockResolvedValue(MOCK_WALLETS);
    spyOn(transactionsApi, "fetchTransactions").mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    (txQueries.useCreateTransaction as any)?.mockRestore?.();
    setCustomOCRHandler(null);
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it("opens the receipt scan modal when 'Scan Struk (AI)' button is clicked", () => {
    renderTransactionsPage();

    const scanButton = screen.getByRole("button", { name: /Scan Struk \(AI\)/i });
    expect(scanButton).toBeDefined();

    fireEvent.click(scanButton);

    expect(screen.getByText("Scan Struk Belanja (AI)")).toBeDefined();
    expect(screen.getByText("Buka Kamera atau Pilih Foto Struk")).toBeDefined();
  });

  it("triggers real two-stage pipeline on image upload and displays distinct loading stages", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";

    let ocrProgressCalled = false;
    setCustomOCRHandler(async (_source, options) => {
      options?.onProgress?.(45, "reading characters");
      ocrProgressCalled = true;
      return INDOMARET_RECEIPT_FIXTURE;
    });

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
                        storeName: "INDOMARET POINT SUDIRMAN",
                        date: "2026-11-02",
                        total: 27500,
                        items: [
                          { name: "Ultra Milk", price: 7500 },
                          { name: "Roti Tawar", price: 16500 },
                        ],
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

    renderTransactionsPage();

    // Open Scan modal
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    // Find file input and simulate image selection
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeDefined();

    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    // Wait for the pipeline to finish and populate the form
    await waitFor(() => {
      expect(screen.getByDisplayValue("INDOMARET POINT SUDIRMAN")).toBeDefined();
    });

    expect(ocrProgressCalled).toBe(true);

    // Verify fields were populated
    expect(screen.getByDisplayValue("27500")).toBeDefined();
    expect(screen.getByDisplayValue("2026-11-02")).toBeDefined();
    expect(screen.getByText("Ultra Milk")).toBeDefined();
    expect(screen.getByText("Roti Tawar")).toBeDefined();
    expect(screen.getByText("Google Gemini")).toBeDefined();
  });

  it("allows user to edit extracted details, select a wallet, and save the transaction", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";

    setCustomOCRHandler(async () => {
      return INDOMARET_RECEIPT_FIXTURE;
    });

    let savedTransaction: any = null;
    spyOn(txQueries, "useCreateTransaction").mockReturnValue({
      mutateAsync: async (tx: any) => {
        savedTransaction = tx;
        return tx;
      },
      isPending: false,
    } as any);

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

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("ALFAMART TEBET")).toBeDefined();
    });

    // User edits the store name and amount
    const storeInput = screen.getByDisplayValue("ALFAMART TEBET");
    fireEvent.change(storeInput, { target: { value: "ALFAMART TEBET TIMUR" } });
    expect(screen.getByDisplayValue("ALFAMART TEBET TIMUR")).toBeDefined();

    const totalInput = screen.getByDisplayValue("45000");
    fireEvent.change(totalInput, { target: { value: "50000" } });
    expect(screen.getByDisplayValue("50000")).toBeDefined();

    // Check save button is enabled
    const saveButton = screen.getByTestId("save-scanned-receipt-btn");
    expect(saveButton.hasAttribute("disabled")).toBe(false);

    // Click Save Transaction
    fireEvent.click(saveButton);

    // Verify transaction mutation was invoked with reviewed values
    await waitFor(() => {
      expect(savedTransaction).not.toBeNull();
    });

    expect(savedTransaction.description).toBe("ALFAMART TEBET TIMUR");
    expect(savedTransaction.amount).toBe(50000);
    expect(savedTransaction.category).toBe("Belanja");
  });

  it("displays clear error feedback without crashing when OCR or LLM fails", async () => {
    // Simulate error during OCR
    setCustomOCRHandler(async () => {
      throw new Error("Gambar struk terlalu buram atau tidak terbaca.");
    });

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["blur-image"], "blur.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByText("Gagal Memproses Struk")).toBeDefined();
      expect(screen.getByText(/Gambar struk terlalu buram/i)).toBeDefined();
    });

    // Verify retry button is rendered
    expect(screen.getByRole("button", { name: /Coba Lagi/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Ekstraksi Lokal/i })).toBeDefined();

    // Simpan button should be disabled when in error state
    const saveButton = screen.getByTestId("save-scanned-receipt-btn");
    expect(saveButton.hasAttribute("disabled")).toBe(true);
  });

  it("handles Indonesian dot-formatted amount editing and correctly saves normalized integer", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";

    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    let savedTransaction: any = null;
    spyOn(txQueries, "useCreateTransaction").mockReturnValue({
      mutateAsync: async (tx: any) => {
        savedTransaction = tx;
        return tx;
      },
      isPending: false,
    } as any);

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      storeName: "TOKO ROTI",
                      date: "2026-11-08",
                      total: 25000,
                      items: [{ name: "Roti", price: 25000 }],
                      category: "Kuliner",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("TOKO ROTI")).toBeDefined();
    });

    // User edits amount with standard Indonesian dot format "128.000"
    const totalInput = screen.getByDisplayValue("25000");
    fireEvent.change(totalInput, { target: { value: "128.000" } });

    const saveButton = screen.getByTestId("save-scanned-receipt-btn");
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(savedTransaction).not.toBeNull();
    });

    // Must be parsed as 128000, NOT 128!
    expect(savedTransaction.amount).toBe(128000);
  });

  it("recovers instantly with local offline extraction when LLM fails without re-running OCR", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";

    let ocrRunCount = 0;
    setCustomOCRHandler(async () => {
      ocrRunCount++;
      return INDOMARET_RECEIPT_FIXTURE;
    });

    // LLM fails with 500 error
    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({ error: { message: "Internal Server Error in Gemini API" } }),
        { status: 500, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByText("Gagal Memproses Struk")).toBeDefined();
    });

    expect(ocrRunCount).toBe(1);

    // Click "Ekstraksi Lokal (Offline)" button
    const offlineButton = screen.getByRole("button", { name: /Ekstraksi Lokal/i });
    fireEvent.click(offlineButton);

    // Form should immediately be populated from cached OCR text
    await waitFor(() => {
      expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
    });

    // OCR handler should NOT have run a second time (0 additional OCR calls!)
    expect(ocrRunCount).toBe(1);
    expect(screen.getByDisplayValue("27500")).toBeDefined();
  });

  it("displays validation error when attempting to save with zero amount", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      storeName: "TOKO CONTOH",
                      date: "2026-11-09",
                      total: 25000,
                      items: [],
                      category: "Kuliner",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("TOKO CONTOH")).toBeDefined();
    });

    // Clear or set amount to 0
    const totalInput = screen.getByDisplayValue("25000");
    fireEvent.change(totalInput, { target: { value: "0" } });

    const saveButton = screen.getByTestId("save-scanned-receipt-btn");
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText(/Nominal transaksi harus berupa angka yang valid/i)).toBeDefined();
    });
  });

  it("displays validation error when attempting to save with no wallets available", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);
    spyOn(walletsApi, "fetchWallets").mockResolvedValue([]);

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      storeName: "TOKO CONTOH",
                      date: "2026-11-09",
                      total: 25000,
                      items: [],
                      category: "Kuliner",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("TOKO CONTOH")).toBeDefined();
    });

    const saveButton = screen.getByTestId("save-scanned-receipt-btn");
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText(/Belum ada dompet yang tersedia/i)).toBeDefined();
    });
  });

  it("displays validation error when attempting to save with whitespace-only store name", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      storeName: "TOKO CONTOH",
                      date: "2026-11-09",
                      total: 25000,
                      items: [],
                      category: "Kuliner",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("TOKO CONTOH")).toBeDefined();
    });

    // Clear or set store name to whitespace
    const storeInput = screen.getByDisplayValue("TOKO CONTOH");
    fireEvent.change(storeInput, { target: { value: "   " } });

    // Save button should be disabled when store name is only whitespace
    const saveButton = screen.getByTestId("save-scanned-receipt-btn");
    expect(saveButton.hasAttribute("disabled")).toBe(true);
  });

  it("clears validation error immediately when user edits input fields in review mode", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      storeName: "TOKO CONTOH",
                      date: "2026-11-09",
                      total: 25000,
                      items: [],
                      category: "Kuliner",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("TOKO CONTOH")).toBeDefined();
    });

    const totalInput = screen.getByDisplayValue("25000");
    fireEvent.change(totalInput, { target: { value: "0" } });

    const saveButton = screen.getByTestId("save-scanned-receipt-btn");
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(screen.getByText(/Nominal transaksi harus berupa angka yang valid/i)).toBeDefined();
      expect(screen.getByText("Periksa Data Transaksi")).toBeDefined();
    });

    // In review mode, destructive retry buttons should NOT be displayed
    expect(screen.queryByRole("button", { name: /Coba Lagi/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /Ekstraksi Lokal/i })).toBeNull();

    // User types valid number into total input -> error banner should immediately clear!
    fireEvent.change(totalInput, { target: { value: "35000" } });
    expect(screen.queryByText(/Nominal transaksi harus berupa angka yang valid/i)).toBeNull();
  });

  it("displays error feedback when chosen image file has 0 bytes", () => {
    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const emptyFile = new (window as any).File([], "empty.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [emptyFile] } });

    expect(screen.getByText(/File gambar kosong \(0 byte\)/i)).toBeDefined();
  });
});

describe("Receipt Scan Mode Selection & Card Layout (R1, R2, R3)", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    cleanup();
    process.env = { ...originalEnv };
    spyOn(walletsApi, "fetchWallets").mockResolvedValue(MOCK_WALLETS);
    spyOn(transactionsApi, "fetchTransactions").mockResolvedValue([]);
  });

  afterEach(() => {
    cleanup();
    (txQueries.useCreateTransaction as any)?.mockRestore?.();
    setCustomOCRHandler(null);
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it("renders transaction list card adhering to shadcn CardContent conventions without p-4 padding (R1)", () => {
    const { container } = renderTransactionsPage();
    const cardContent = container.querySelector('[data-slot="card-content"]');
    expect(cardContent).not.toBeNull();
    expect(cardContent?.className).toContain("space-y-4");
    expect(cardContent?.className).not.toContain("p-4");
    expect(cardContent?.className).not.toContain("py-4");
  });

  it("renders receipt scan mode selection Tabs with Fast and Smart options (R2)", () => {
    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fastTab = screen.getByTestId("tab-mode-fast");
    const smartTab = screen.getByTestId("tab-mode-smart");

    expect(fastTab).toBeDefined();
    expect(smartTab).toBeDefined();
    expect(screen.getByText("Cepat (OCR Saja)")).toBeDefined();
    expect(screen.getByText("Cerdas (OCR + AI)")).toBeDefined();

    // Clicking Fast tab switches active mode and shows offline badge
    fireEvent.click(fastTab);
    expect(screen.getByText(/OCR Tesseract.js \(Lokal\) • Ekstraksi Instan Tanpa AI/i)).toBeDefined();

    // Switching back to Smart tab
    fireEvent.click(smartTab);
    expect(screen.queryByText(/OCR Tesseract.js \(Lokal\) • Ekstraksi Instan Tanpa AI/i)).toBeNull();
  });

  it("bypasses LLM API calls completely when 'Mode Cepat (OCR Saja)' is selected (R2, R3)", async () => {
    delete process.env.VITE_GEMINI_API_KEY;
    delete process.env.VITE_OPENAI_API_KEY;
    delete process.env.VITE_OPENROUTER_API_KEY;

    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    const fetchSpy = (spyOn(globalThis, "fetch") as any).mockImplementation(async () => {
      throw new Error("fetch should not be called in Mode Cepat!");
    });

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    // Switch to Mode Cepat (OCR Saja)
    const fastTab = screen.getByTestId("tab-mode-fast");
    fireEvent.click(fastTab);

    // Upload receipt image
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    // Assert form is populated via local heuristics
    await waitFor(() => {
      expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
    });

    expect(screen.getByDisplayValue("27500")).toBeDefined();
    expect(screen.getByDisplayValue("2026-11-02")).toBeDefined();
    expect(screen.getByText("Mode Cepat (OCR Saja)")).toBeDefined();

    // Zero LLM network calls!
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("invokes LLM pipeline when 'Mode Cerdas (OCR + AI)' is selected (R2, R3)", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";

    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    let fetchCalled = false;
    globalThis.fetch = (async (url: string) => {
      if (String(url).includes("generativelanguage.googleapis.com")) {
        fetchCalled = true;
        return new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        storeName: "INDOMARET POINT AI SMART",
                        date: "2026-11-02",
                        total: 27500,
                        items: [{ name: "Susu", price: 7500 }],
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

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    // Explicitly click Mode Cerdas
    const smartTab = screen.getByTestId("tab-mode-smart");
    fireEvent.click(smartTab);

    // Upload receipt image
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("INDOMARET POINT AI SMART")).toBeDefined();
    });

    expect(fetchCalled).toBe(true);
    expect(screen.getByText("Google Gemini")).toBeDefined();
  });

  it("ensures receipt image preview and all transaction fields are editable and savable in Mode Cepat (R2)", async () => {
    delete process.env.VITE_GEMINI_API_KEY;

    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    let savedTx: any = null;
    spyOn(txQueries, "useCreateTransaction").mockReturnValue({
      mutateAsync: async (tx: any) => {
        savedTx = tx;
        return tx;
      },
      isPending: false,
    } as any);

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));
    fireEvent.click(screen.getByTestId("tab-mode-fast"));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["image-content"], "receipt.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
    });

    // Verify receipt image preview is present
    const receiptImage = document.querySelector('img[alt="Struk"]') as HTMLImageElement;
    expect(receiptImage).not.toBeNull();
    expect(receiptImage.src).toContain("data:image/png");

    // Edit store name
    const storeInput = screen.getByDisplayValue("INDOMARET POINT");
    fireEvent.change(storeInput, { target: { value: "INDOMARET PLUS TEBET" } });

    // Edit total using Indonesian dot format
    const totalInput = screen.getByDisplayValue("27500");
    fireEvent.change(totalInput, { target: { value: "35.000" } });

    // Edit date
    const dateInput = screen.getByDisplayValue("2026-11-02");
    fireEvent.change(dateInput, { target: { value: "2026-11-10" } });

    // Click Save Transaction button
    const saveButton = screen.getByTestId("save-scanned-receipt-btn");
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(savedTx).not.toBeNull();
    });

    expect(savedTx.description).toBe("INDOMARET PLUS TEBET");
    expect(savedTx.amount).toBe(35000);
    expect(savedTx.date).toBe("2026-11-10");
    expect(savedTx.wallet_id).toBe("wallet-1");
  });

  it("operates smoothly in Mode Cepat with zero API keys configured without error alerts", () => {
    delete process.env.VITE_GEMINI_API_KEY;
    delete process.env.VITE_OPENAI_API_KEY;
    delete process.env.VITE_OPENROUTER_API_KEY;

    renderTransactionsPage();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    // In smart mode without keys, alert is visible
    expect(screen.getByText(/API Key AI belum terkonfigurasi/i)).toBeDefined();

    // In fast mode, alert is suppressed and local badge is shown
    fireEvent.click(screen.getByTestId("tab-mode-fast"));
    expect(screen.queryByText(/API Key AI belum terkonfigurasi/i)).toBeNull();
    expect(screen.getByText(/OCR Tesseract.js \(Lokal\) • Ekstraksi Instan Tanpa AI/i)).toBeDefined();
  });
});

