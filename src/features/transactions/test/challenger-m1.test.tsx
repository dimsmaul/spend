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
import * as walletQueries from "@/features/wallets/query/queries";

const MOCK_WALLETS = [
  { id: "w-primary", name: "BCA Utama", type: "BANK" as const, balance: 10000000, currency: "IDR" },
  { id: "w-secondary", name: "GoPay", type: "E_WALLET" as const, balance: 500000, currency: "IDR" },
];

function renderTransactions(mockTx: any[] = []) {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  });

  spyOn(walletsApi, "fetchWallets").mockResolvedValue(MOCK_WALLETS);
  spyOn(transactionsApi, "fetchTransactions").mockResolvedValue(mockTx);
  spyOn(txQueries, "useTransactions").mockReturnValue({
    data: mockTx,
    isLoading: false,
  } as any);
  spyOn(walletQueries, "useWallets").mockReturnValue({
    data: MOCK_WALLETS,
    isLoading: false,
  } as any);

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={["/transactions"]}>
        <TransactionsPage />
      </MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Adversarial Empirical Verification: Requirement R1 (Card Layout & Padding)", () => {
  beforeEach(() => {
    cleanup();
  });

  afterEach(() => {
    cleanup();
  });

  it("empirically verifies CardContent classes do NOT contain p-4 or py-4 with empty list", () => {
    const { container } = renderTransactions([]);
    const cardContent = container.querySelector('[data-slot="card-content"]');
    expect(cardContent).not.toBeNull();
    const classNames = cardContent?.className.split(/\s+/) || [];

    // Assert exact class adherence
    expect(classNames).toContain("space-y-4");
    // no horizontal inset of its own: the list lines up with the page header on both sides
    expect(classNames).toContain("px-0");
    expect(classNames).not.toContain("p-4");
    expect(classNames).not.toContain("py-4");
    expect(classNames).not.toContain("pt-4");
    expect(classNames).not.toContain("pb-4");

    // Parent Card adds no padding around the list either
    const card = container.querySelector('[data-slot="card"]');
    expect(card).not.toBeNull();
    expect(card?.className).toContain("py-0");
  });

  it("handles extreme data variations (100 items, ultra-long strings, huge amounts) without layout anomalies", () => {
    const stressTxList = Array.from({ length: 100 }).map((_, i) => ({
      id: `tx-stress-${i}`,
      description: `Very Long Transaction Merchant Description That Could Potentially Break Layout If Flex Truncation Fails #${i} `.repeat(3),
      amount: 999999999999,
      type: i % 2 === 0 ? ("EXPENSE" as const) : ("INCOME" as const),
      category: "Belanja",
      wallet_id: "w-primary",
      wallet_name: "BCA Utama",
      date: "2026-11-10",
      created_at: "2026-11-10T00:00:00Z",
    }));

    const { container } = renderTransactions(stressTxList);
    const cardContent = container.querySelector('[data-slot="card-content"]');
    expect(cardContent).not.toBeNull();

    // Verify row items
    const rows = cardContent?.querySelectorAll(".flex.items-center.justify-between");
    // 100 items are paged: one page (20 rows) is rendered at a time
    expect(rows?.length).toBe(20);

    // Verify first row has truncate and min-w-0 classes to prevent horizontal blowout
    const firstRowDesc = rows?.[0]?.querySelector("p.truncate");
    expect(firstRowDesc).not.toBeNull();

    const minW0Container = rows?.[0]?.querySelector(".min-w-0");
    expect(minW0Container).not.toBeNull();
  });
});

describe("Adversarial Empirical Verification: Requirement R2 (Tabs Mode Switching)", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    cleanup();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    cleanup();
    setCustomOCRHandler(null);
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it("allows seamless toggling between Fast and Smart tabs repeatedly before scanning", () => {
    delete process.env.VITE_GEMINI_API_KEY;
    delete process.env.VITE_OPENAI_API_KEY;
    delete process.env.VITE_OPENROUTER_API_KEY;

    renderTransactions();

    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fastTab = screen.getByTestId("tab-mode-fast");
    const smartTab = screen.getByTestId("tab-mode-smart");

    // Inspect attributes
    // In Base UI Tabs, the selected tab has aria-selected="true" and data-active=""
    expect(smartTab.getAttribute("aria-selected")).toBe("true");
    expect(fastTab.getAttribute("aria-selected")).toBe("false");
    expect(screen.getByText(/API Key AI belum terkonfigurasi/i)).toBeDefined();

    // Toggle 1: Fast
    fireEvent.click(fastTab);
    expect(fastTab.getAttribute("aria-selected")).toBe("true");
    expect(smartTab.getAttribute("aria-selected")).toBe("false");
    expect(screen.queryByText(/API Key AI belum terkonfigurasi/i)).toBeNull();
    expect(screen.getByText(/OCR Tesseract.js \(Lokal\) • Ekstraksi Instan Tanpa AI/i)).toBeDefined();

    // Toggle 2: Smart
    fireEvent.click(smartTab);
    expect(smartTab.getAttribute("aria-selected")).toBe("true");
    expect(fastTab.getAttribute("aria-selected")).toBe("false");
    expect(screen.getByText(/API Key AI belum terkonfigurasi/i)).toBeDefined();
    expect(screen.queryByText(/OCR Tesseract.js \(Lokal\) • Ekstraksi Instan Tanpa AI/i)).toBeNull();

    // Toggle 3: Back to Fast
    fireEvent.click(fastTab);
    expect(fastTab.getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/OCR Tesseract.js \(Lokal\) • Ekstraksi Instan Tanpa AI/i)).toBeDefined();
  });

  it("disables tabs triggers while scanning is in progress to prevent race conditions", async () => {
    let resolveOcr: (val: string) => void;
    const ocrPromise = new Promise<string>((resolve) => {
      resolveOcr = resolve;
    });

    setCustomOCRHandler(async () => ocrPromise);

    renderTransactions();
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fastTab = screen.getByTestId("tab-mode-fast") as HTMLButtonElement;
    const smartTab = screen.getByTestId("tab-mode-smart") as HTMLButtonElement;

    // Trigger file selection with a non-empty file
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["valid-image-content"], "test.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    // While in progress, tabs must be disabled (via disabled or aria-disabled)
    await waitFor(() => {
      const isDisabled =
        fastTab.disabled === true ||
        fastTab.getAttribute("aria-disabled") === "true" ||
        fastTab.hasAttribute("data-disabled");
      expect(isDisabled).toBe(true);
    });

    // Resolve OCR
    resolveOcr!(INDOMARET_RECEIPT_FIXTURE);

    // After scanning completes, tabs become re-enabled
    await waitFor(() => {
      const isEnabled =
        fastTab.disabled === false ||
        fastTab.getAttribute("aria-disabled") !== "true";
      expect(isEnabled).toBe(true);
    });
  });

  it("persists chosen mode across reset / retry ('Ulangi')", async () => {
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    renderTransactions();
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    // Switch to Fast mode
    fireEvent.click(screen.getByTestId("tab-mode-fast"));

    // Upload receipt
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["data"], "test.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("INDOMARET POINT")).toBeDefined();
    });

    // Click 'Ulangi'
    const ulangiButton = screen.getByRole("button", { name: /Ulangi/i });
    fireEvent.click(ulangiButton);

    // Verify it returned to upload state AND preserved Fast mode!
    expect(screen.getByText("Buka Kamera atau Pilih Foto Struk")).toBeDefined();
    expect(screen.getByTestId("tab-mode-fast").getAttribute("aria-selected")).toBe("true");
    expect(screen.getByText(/OCR Tesseract.js \(Lokal\) • Ekstraksi Instan Tanpa AI/i)).toBeDefined();
  });
});

describe("Adversarial Empirical Verification: Mode Cerdas (OCR + AI) Robustness", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    cleanup();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    cleanup();
    setCustomOCRHandler(null);
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
  });

  it("handles OpenAI provider invocation and data binding", async () => {
    delete process.env.VITE_GEMINI_API_KEY;
    process.env.VITE_OPENAI_API_KEY = "sk-mock-openai-key";
    process.env.VITE_OPENAI_MODEL = "gpt-4o-mini";

    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    let capturedUrl = "";
    let capturedHeaders: any = {};
    let capturedBody: any = null;

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedHeaders = init?.headers;
      capturedBody = JSON.parse(init?.body as string);

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  storeName: "OPENAI TEST MART",
                  date: "2026-11-09",
                  total: 88000,
                  category: "Belanja",
                  items: [{ name: "Kopi Arabika", price: 88000 }],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactions();
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["data"], "test.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("OPENAI TEST MART")).toBeDefined();
    });

    expect(capturedUrl).toBe("https://api.openai.com/v1/chat/completions");
    expect(capturedHeaders["Authorization"]).toBe("Bearer sk-mock-openai-key");
    expect(capturedBody.model).toBe("gpt-4o-mini");
    expect(screen.getByDisplayValue("88000")).toBeDefined();
    expect(screen.getByDisplayValue("2026-11-09")).toBeDefined();
    expect(screen.getByText("OpenAI")).toBeDefined();
    expect(screen.getByText("Kopi Arabika")).toBeDefined();
  });

  it("handles OpenRouter provider invocation and data binding", async () => {
    delete process.env.VITE_GEMINI_API_KEY;
    delete process.env.VITE_OPENAI_API_KEY;
    process.env.VITE_OPENROUTER_API_KEY = "sk-mock-openrouter-key";

    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    let capturedUrl = "";
    let capturedHeaders: any = {};

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = String(url);
      capturedHeaders = init?.headers;

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  storeName: "OPENROUTER CAFE",
                  date: "2026-11-07",
                  total: 62000,
                  category: "Kuliner",
                  items: [{ name: "Croissant", price: 32000 }, { name: "Latte", price: 30000 }],
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactions();
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["data"], "test.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("OPENROUTER CAFE")).toBeDefined();
    });

    expect(capturedUrl).toBe("https://openrouter.ai/api/v1/chat/completions");
    expect(capturedHeaders["Authorization"]).toBe("Bearer sk-mock-openrouter-key");
    expect(screen.getByDisplayValue("62000")).toBeDefined();
    expect(screen.getByText("OpenRouter")).toBeDefined();
  });

  it("handles Markdown fences and extraneous wrapper text returned by LLMs", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    // LLM outputs markdown ```json wrapper with commentary
    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: "Berikut data terstruktur struk:\n```json\n{\n  \"storeName\": \"WARUNG KOPI KITA\",\n  \"total\": 15000,\n  \"date\": \"2026-11-10\",\n  \"category\": \"Kuliner\"\n}\n```\nSemoga membantu!",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactions();
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["data"], "test.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByDisplayValue("WARUNG KOPI KITA")).toBeDefined();
    });

    expect(screen.getByDisplayValue("15000")).toBeDefined();
    expect(screen.getByDisplayValue("2026-11-10")).toBeDefined();
  });

  it("gracefully surfaces 401 Unauthorized errors from LLM provider without unhandled exceptions", async () => {
    process.env.VITE_GEMINI_API_KEY = "invalid-key";
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: 401,
            message: "API_KEY_INVALID: The provided API key is expired or invalid.",
            status: "UNAUTHENTICATED",
          },
        }),
        { status: 401, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactions();
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["data"], "test.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByText("Gagal Memproses Struk")).toBeDefined();
      expect(screen.getByText(/API_KEY_INVALID/i)).toBeDefined();
    });

    // Verify recovery options remain functional
    expect(screen.getByRole("button", { name: /Coba Lagi/i })).toBeDefined();
    expect(screen.getByRole("button", { name: /Ekstraksi Lokal/i })).toBeDefined();
  });

  it("gracefully surfaces 429 Rate Limit errors from LLM provider", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({
          error: {
            code: 429,
            message: "RESOURCE_EXHAUSTED: Quota exceeded for quota metric 'GenerateContent requests'.",
            status: "RESOURCE_EXHAUSTED",
          },
        }),
        { status: 429, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    renderTransactions();
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["data"], "test.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByText("Gagal Memproses Struk")).toBeDefined();
      expect(screen.getByText(/RESOURCE_EXHAUSTED/i)).toBeDefined();
    });
  });

  it("gracefully handles complete network failure (TypeError: Failed to fetch)", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-key";
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    globalThis.fetch = (async () => {
      throw new TypeError("Failed to fetch");
    }) as any;

    renderTransactions();
    fireEvent.click(screen.getByRole("button", { name: /Scan Struk \(AI\)/i }));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    const mockFile = new (window as any).File(["data"], "test.png", { type: "image/png" });
    fireEvent.change(fileInput, { target: { files: [mockFile] } });

    await waitFor(() => {
      expect(screen.getByText("Gagal Memproses Struk")).toBeDefined();
      expect(screen.getByText(/Failed to fetch/i)).toBeDefined();
    });
  });
});
