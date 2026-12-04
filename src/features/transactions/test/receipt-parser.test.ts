import { describe, it, expect, beforeEach, afterEach, spyOn } from "bun:test";
import {
  extractJsonFromText,
  normalizeCategory,
  normalizeDate,
  normalizePrice,
  standardizeReceipt,
  parseReceiptHeuristic,
  parseReceiptWithLLM,
  getConfiguredProviders,
  STANDARD_CATEGORIES,
} from "../receipt/llm-parser";
import { performOCR, setCustomOCRHandler } from "../receipt/ocr-service";
import { processReceipt } from "../receipt/receipt-pipeline";
import type { ScanProgress } from "../receipt/types";

import {
  INDOMARET_RECEIPT_FIXTURE,
  STARBUCKS_RECEIPT_FIXTURE,
  PERTAMINA_RECEIPT_FIXTURE,
  KIMIA_FARMA_RECEIPT_FIXTURE,
} from "@/test/fixtures";

describe("Receipt Parser Utilities", () => {
  it("normalizes category strings into standard categories", () => {
    expect(STANDARD_CATEGORIES).toContain("Kuliner");
    expect(STANDARD_CATEGORIES).toContain("Belanja");
    expect(STANDARD_CATEGORIES).toContain("Transport");
    expect(STANDARD_CATEGORIES).toContain("Tagihan");
    expect(STANDARD_CATEGORIES).toContain("Hiburan");
    expect(STANDARD_CATEGORIES).toContain("Kesehatan");
    expect(STANDARD_CATEGORIES).toContain("Investasi");
    expect(STANDARD_CATEGORIES).toContain("Lainnya");

    const providers = getConfiguredProviders();
    expect(Array.isArray(providers)).toBe(true);

    expect(normalizeCategory("Makanan & Minuman")).toBe("Kuliner");
    expect(normalizeCategory("Kopi & Cafe")).toBe("Kuliner");
    expect(normalizeCategory("Supermarket / Minimarket")).toBe("Belanja");
    expect(normalizeCategory("Groceries")).toBe("Belanja");
    expect(normalizeCategory("Bensin & BBM")).toBe("Transport");
    expect(normalizeCategory("Tol & Parkir")).toBe("Transport");
    expect(normalizeCategory("Tagihan Listrik PLN")).toBe("Tagihan");
    expect(normalizeCategory("Bioskop XXI")).toBe("Hiburan");
    expect(normalizeCategory("Apotek & Obat")).toBe("Kesehatan");
    expect(normalizeCategory("Beli Reksa Dana")).toBe("Investasi");
    expect(normalizeCategory("Unrecognized Misc Category")).toBe("Lainnya");
    expect(normalizeCategory(undefined)).toBe("Kuliner");
  });

  it("normalizes date strings into ISO YYYY-MM-DD", () => {
    expect(normalizeDate("2026-11-09")).toBe("2026-11-09");
    expect(normalizeDate("02/11/2026")).toBe("2026-11-02");
    expect(normalizeDate("05-11-2026")).toBe("2026-11-05");
    expect(normalizeDate("6.11.2026")).toBe("2026-11-06");
    expect(normalizeDate("06/11/26")).toBe("2026-11-06");

    // Timestamps and times should be stripped cleanly (including Indonesian dot notation and prefixes)
    expect(normalizeDate("2026-11-08 13:45:00")).toBe("2026-11-08");
    expect(normalizeDate("08/11/2026 14:30")).toBe("2026-11-08");
    expect(normalizeDate("2026-11-08T15:00:00Z")).toBe("2026-11-08");
    expect(normalizeDate("09/11/2026 14.35")).toBe("2026-11-09");
    expect(normalizeDate("09/11/2026 14.35 WIB")).toBe("2026-11-09");
    expect(normalizeDate("09/11/2026 pukul 14:35")).toBe("2026-11-09");
    expect(normalizeDate("09/11/2026 jam 14.35.10")).toBe("2026-11-09");

    // Textual Indonesian and English months (DD Month YYYY, Month DD YYYY, and ordinals)
    expect(normalizeDate("10 November 2026")).toBe("2026-11-10");
    expect(normalizeDate("10 Nopember 2026")).toBe("2026-11-10");
    expect(normalizeDate("15-Des-2025")).toBe("2025-12-15");
    expect(normalizeDate("5 Jan 26")).toBe("2026-01-05");
    expect(normalizeDate("Nov 09, 2026")).toBe("2026-11-09");
    expect(normalizeDate("November 9, 2026")).toBe("2026-11-09");
    expect(normalizeDate("9th November 2026")).toBe("2026-11-09");

    // Invalid/empty defaults to today's date
    const today = new Date().toISOString().split("T")[0];
    expect(normalizeDate("invalid-date")).toBe(today);
    expect(normalizeDate(undefined)).toBe(today);
  });

  it("normalizes prices with IDR thousand separators", () => {
    expect(normalizePrice(78500)).toBe(78500);
    expect(normalizePrice("78500")).toBe(78500);
    expect(normalizePrice("Rp 78.500")).toBe(78500);
    expect(normalizePrice("101.200,00")).toBe(101200);
    expect(normalizePrice("250.000")).toBe(250000);
    expect(normalizePrice("1.500.000")).toBe(1500000);

    // Thousands formatted with standard commas (e.g. English receipt or LLM)
    expect(normalizePrice("15,000")).toBe(15000);
    expect(normalizePrice("150,000")).toBe(150000);
    expect(normalizePrice("1,500,000")).toBe(1500000);
    expect(normalizePrice("15,000.00")).toBe(15000);
    expect(normalizePrice("15000,50")).toBe(15000.5);

    // Formatted prices with discount notes or Indonesian trailing dash
    expect(normalizePrice("Rp. 15.000 (Disc. 10%)")).toBe(15000);
    expect(normalizePrice("Rp 50.000 (diskon 5%)")).toBe(50000);
    expect(normalizePrice("25.000,-")).toBe(25000);
    expect(normalizePrice("Rp 100.000,-")).toBe(100000);

    expect(normalizePrice("invalid")).toBe(0);
    expect(normalizePrice(null)).toBe(0);
    expect(normalizePrice("")).toBe(0);
  });

  it("does not mistake street addresses containing digits and text for dates", () => {
    const today = new Date().toISOString().split("T")[0];
    expect(normalizeDate("JL. SUDIRMAN NO. 45 JAKARTA 10220")).toBe(today);
    expect(normalizeDate("JL. GATOT SUBROTO KAV 52")).toBe(today);
  });

  it("standardizes receipt objects unwrapping arrays or nested receipt wrappers", () => {
    // Array wrapped output from LLMs
    const arrayOutput = [
      {
        storeName: "Starbucks Mall",
        total: 65000,
        items: [{ name: "Frappuccino", price: 65000 }],
        category: "Kuliner",
      },
    ];
    const parsedArray = standardizeReceipt(arrayOutput, "raw text");
    expect(parsedArray.storeName).toBe("Starbucks Mall");
    expect(parsedArray.total).toBe(65000);
    expect(parsedArray.items.length).toBe(1);

    // Object with nested receipt wrapper
    const nestedOutput = {
      receipt: {
        storeName: "Indomaret Tebet",
        total: "25.000",
        items: [{ name: "Roti", price: 25000 }, { name: "", price: 0 }],
        category: "Belanja",
      },
    };
    const parsedNested = standardizeReceipt(nestedOutput, "raw text");
    expect(parsedNested.storeName).toBe("Indomaret Tebet");
    expect(parsedNested.total).toBe(25000);
    expect(parsedNested.items.length).toBe(1); // empty item filtered out
  });

  it("handles alternative property names and filters tax or total lines from items", () => {
    const alternativeLlmOutput = {
      merchant: "KFC Grand Indonesia",
      transaction_date: "2026-11-09",
      total_amount: 89000,
      kategori: "Kuliner",
      line_items: [
        { item_name: "Super Besar 1", harga: 45000 },
        { item_name: "Crispy Strips", harga: 35000 },
        { item_name: "PB1 (10%)", harga: 8000 },
        { item_name: "TOTAL HARGA", harga: 89000 },
      ],
    };

    const parsed = standardizeReceipt(alternativeLlmOutput, "raw text");
    expect(parsed.storeName).toBe("KFC Grand Indonesia");
    expect(parsed.date).toBe("2026-11-09");
    expect(parsed.total).toBe(89000);
    expect(parsed.category).toBe("Kuliner");
    // Tax and total lines should be filtered out from line_items
    expect(parsed.items.length).toBe(2);
    expect(parsed.items.map((i) => i.name)).toEqual(["Super Besar 1", "Crispy Strips"]);
  });

  it("handles object or dictionary items and excludes rounding, discounts, and tender in standardizeReceipt", () => {
    const outputWithDictAndAdjustments = {
      vendor: "ALFAMART TEBET",
      transaction_date: "09/11/2026 14.35",
      total_amount: "45.100",
      expense_category: "Belanja Kebutuhan",
      items: {
        "item_1": { product_name: "Roti Tawar", cost: 15000 },
        "item_2": { nama_barang: "Susu UHT", total_price: 30000 },
        "item_3": { name: "DISKON MEMBER", amount: 5000 },
        "item_4": { name: "PEMBULATAN", price: 100 },
        "item_5": { name: "BIAYA LAYANAN", price: 1000 },
        "item_6": { name: "TUNAI", price: 50000 },
        "item_7": { name: "KEMBALIAN", price: 4900 },
      },
    };

    const parsed = standardizeReceipt(outputWithDictAndAdjustments, "raw text");
    expect(parsed.storeName).toBe("ALFAMART TEBET");
    expect(parsed.date).toBe("2026-11-09");
    expect(parsed.total).toBe(45100);
    expect(parsed.category).toBe("Belanja");
    // Only real products should remain: Roti Tawar and Susu UHT
    expect(parsed.items.length).toBe(2);
    expect(parsed.items[0]).toEqual({ name: "Roti Tawar", price: 15000 });
    expect(parsed.items[1]).toEqual({ name: "Susu UHT", price: 30000 });
  });

  it("extracts JSON from LLM output with or without markdown code fences", () => {
    const rawJson = '{"storeName": "Alfamart", "total": 15000}';
    expect(extractJsonFromText(rawJson)).toEqual({ storeName: "Alfamart", total: 15000 });

    const markdownJson = `\`\`\`json\n{"storeName": "Indomaret", "total": 25000}\n\`\`\``;
    expect(extractJsonFromText(markdownJson)).toEqual({ storeName: "Indomaret", total: 25000 });

    const surroundingText = `Here is the receipt result:\n\`\`\`json\n{"storeName": "KFC", "total": 65000}\n\`\`\`\nHope this helps!`;
    expect(extractJsonFromText(surroundingText)).toEqual({ storeName: "KFC", total: 65000 });
  });

  it("throws clear error when text contains no valid JSON", () => {
    expect(() => extractJsonFromText("Sorry, I could not read this receipt.")).toThrow(
      "Respon AI tidak mengandung format JSON yang valid."
    );
  });
});

describe("Sample Receipt Text Fixtures Parsing (Heuristics)", () => {
  it("correctly parses Indomaret receipt fixture", () => {
    const result = parseReceiptHeuristic(INDOMARET_RECEIPT_FIXTURE);

    expect(result.storeName).toBe("INDOMARET POINT");
    expect(result.date).toBe("2026-11-02");
    expect(result.total).toBe(27500);
    expect(result.category).toBe("Belanja");
    expect(result.items.length).toBeGreaterThanOrEqual(3);
    expect(result.items.some((i) => i.name.includes("ULTRA MILK") && i.price === 7500)).toBe(true);
  });

  it("correctly parses Starbucks receipt fixture", () => {
    const result = parseReceiptHeuristic(STARBUCKS_RECEIPT_FIXTURE);

    expect(result.storeName).toBe("STARBUCKS COFFEE");
    expect(result.date).toBe("2026-11-04");
    expect(result.total).toBe(101200);
    expect(result.category).toBe("Kuliner");
    expect(result.items.some((i) => i.name.includes("CAFFE LATTE") && i.price === 54000)).toBe(true);
    expect(result.items.some((i) => i.name.includes("CROISSANT") && i.price === 38000)).toBe(true);
    // PB1 restaurant tax must NOT be extracted as a line item
    expect(result.items.some((i) => i.name.includes("PB1"))).toBe(false);
  });

  it("correctly parses SPBU Pertamina fuel receipt fixture", () => {
    const result = parseReceiptHeuristic(PERTAMINA_RECEIPT_FIXTURE);

    expect(result.storeName).toContain("PERTAMINA");
    expect(result.date).toBe("2026-11-05");
    expect(result.total).toBe(250000);
    expect(result.category).toBe("Transport");
    // Station number SPBU and HARGA/LITER must NOT be extracted as items
    expect(result.items.some((i) => i.name.includes("SPBU"))).toBe(false);
    expect(result.items.some((i) => i.name.includes("HARGA/LITER"))).toBe(false);
    expect(result.items.some((i) => i.name.includes("PERTAMAX"))).toBe(true);
  });

  it("correctly parses Apotek Kimia Farma receipt fixture", () => {
    const result = parseReceiptHeuristic(KIMIA_FARMA_RECEIPT_FIXTURE);

    expect(result.storeName).toBe("APOTEK KIMIA FARMA");
    expect(result.date).toBe("2026-11-06");
    expect(result.total).toBe(53500);
    expect(result.category).toBe("Kesehatan");
    expect(result.items.some((i) => i.name.includes("PANADOL") && i.price === 18500)).toBe(true);
  });

  it("does not let cash tender or change override the receipt total", () => {
    const cashReceipt = `
TOKO BERKAH
10 November 2026
Minyak Goreng 2L 35.000
Beras 5kg 65.000
SUBTOTAL 100.000
TOTAL 100.000
TUNAI / BAYAR CASH 150.000
KEMBALIAN 50.000
    `;
    const result = parseReceiptHeuristic(cashReceipt);
    expect(result.storeName).toBe("TOKO BERKAH");
    expect(result.date).toBe("2026-11-10");
    expect(result.total).toBe(100000);
    expect(result.items.length).toBe(2);
    expect(result.items[0].name).toBe("Minyak Goreng 2L");
    expect(result.items[1].name).toBe("Beras 5kg");
  });

  it("correctly handles receipt total lines with item quantities (e.g. 5 ITEM, 3 QTY)", () => {
    const receiptWithQtyTotal = `
WARUNG KOPI NIKMAT
12/11/2026 15:30
Kopi Susu Gula Aren 18.000
Roti Bakar Coklat 22.000
TOTAL HARGA 2 ITEM RP. 40.000
TUNAI 50.000
KEMBALIAN 10.000
    `;
    const result = parseReceiptHeuristic(receiptWithQtyTotal);
    expect(result.storeName).toBe("WARUNG KOPI NIKMAT");
    expect(result.date).toBe("2026-11-12");
    expect(result.total).toBe(40000); // Must be 40000, NOT 2!
    expect(result.items.length).toBe(2);
  });

  it("ignores metadata label lines such as phone numbers, receipt IDs, and cashiers", () => {
    const noisyReceipt = `
INDOMARET POINT
JL. SUDIRMAN NO. 45 JAKARTA 10220
TELP: 081234567890
NO. STRUK: 98765432
KASIR: 001
10-11-2026 14:00
ROTI TAWAR 15.000
TOTAL : 15.000
TUNAI 50.000
KEMBALIAN 35.000
    `;
    const result = parseReceiptHeuristic(noisyReceipt);
    expect(result.storeName).toBe("INDOMARET POINT");
    expect(result.date).toBe("2026-11-10");
    expect(result.total).toBe(15000);
    expect(result.items.length).toBe(1);
    expect(result.items[0].name).toBe("ROTI TAWAR");
    expect(result.items[0].price).toBe(15000);
    // No telephone numbers or cashier numbers extracted as items!
    expect(result.items.some((i) => i.name.includes("TELP"))).toBe(false);
    expect(result.items.some((i) => i.name.includes("STRUK"))).toBe(false);
    expect(result.items.some((i) => i.name.includes("KASIR"))).toBe(false);
  });

  it("extracts store name accurately even when headers contain 4+ lines of greetings, tax, and address", () => {
    const deepHeaderReceipt = `
SELAMAT DATANG DI TOKO KAMI
STRUK RESMI PEMBELIAN
NPWP: 01.234.567.8-901.000
JL. RAYA BOGOR KM 28 NO. 15
SUPERINDO BOGOR
10-11-2026 14.35 WIB
APEL FUJI 25.000
ROTI TAWAR 15.000
TOTAL 40.000
    `;
    const result = parseReceiptHeuristic(deepHeaderReceipt);
    expect(result.storeName).toBe("SUPERINDO BOGOR");
    expect(result.date).toBe("2026-11-10");
    expect(result.total).toBe(40000);
    expect(result.category).toBe("Belanja");
    expect(result.items.length).toBe(2);
  });

  it("excludes rounding (PEMBULATAN), service fees, and discounts from line items in heuristic parser", () => {
    const receiptWithAdjustments = `
ALFAMART TEBET
10-11-2026
SUSU KOTAK 15.000
ROTI COKLAT 10.000
DISKON MEMBER -5.000
BIAYA LAYANAN 1.000
PEMBULATAN 100
TOTAL 21.100
TUNAI 50.000
KEMBALIAN 28.900
    `;
    const result = parseReceiptHeuristic(receiptWithAdjustments);
    expect(result.storeName).toBe("ALFAMART TEBET");
    expect(result.total).toBe(21100);
    // Only real purchased products: Susu Kotak and Roti Coklat
    expect(result.items.length).toBe(2);
    expect(result.items.map((i) => i.name)).toEqual(["SUSU KOTAK", "ROTI COKLAT"]);
  });

  it("cleans unit price multiplication and list numbering annotations from product names", () => {
    const receiptWithUnitPrices = `
SUPERMARKET MAKMUR
1. INDOMIE GORENG 2X 3.500 7.000
2. ULTRA MILK 250ML @ 7.500 15.000
TOTAL 22.000
    `;
    const result = parseReceiptHeuristic(receiptWithUnitPrices);
    expect(result.items.length).toBe(2);
    expect(result.items[0]).toEqual({ name: "INDOMIE GORENG", price: 7000 });
    expect(result.items[1]).toEqual({ name: "ULTRA MILK 250ML", price: 15000 });
  });

  it("correctly categorizes expanded retail, transport, health, and telecom receipts", () => {
    const retailReceipt = `UNIQLO GRAND INDONESIA\nKAOS POLOS 149.000\nTOTAL 149.000`;
    expect(parseReceiptHeuristic(retailReceipt).category).toBe("Belanja");

    const rideReceipt = `GRAB INDONESIA\nPERJALANAN ANCOL 45.000\nTOTAL 45.000`;
    expect(parseReceiptHeuristic(rideReceipt).category).toBe("Transport");

    const healthReceipt = `RUMAH SAKIT SILOAM\nKONSULTASI DOKTER 250.000\nTOTAL 250.000`;
    expect(parseReceiptHeuristic(healthReceipt).category).toBe("Kesehatan");

    const telcoReceipt = `TELKOMSEL HALO\nTAGIHAN BULANAN 150.000\nTOTAL 150.000`;
    expect(parseReceiptHeuristic(telcoReceipt).category).toBe("Tagihan");
  });
});

describe("Multi-Provider LLM Configuration & Execution", () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    delete process.env.VITE_GEMINI_API_KEY;
    delete process.env.VITE_OPENAI_API_KEY;
    delete process.env.VITE_OPENROUTER_API_KEY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
  });

  it("throws descriptive error when no LLM API keys are configured and local fallback is disabled", async () => {
    await expect(
      parseReceiptWithLLM(INDOMARET_RECEIPT_FIXTURE, { allowLocalFallback: false })
    ).rejects.toThrow("Tidak ada API Key LLM yang terkonfigurasi");
  });

  it("falls back to local heuristic extraction when allowLocalFallback is true and no keys are configured", async () => {
    const result = await parseReceiptWithLLM(INDOMARET_RECEIPT_FIXTURE, { allowLocalFallback: true });
    expect(result.storeName).toBe("INDOMARET POINT");
    expect(result.total).toBe(27500);
  });

  it("successfully parses receipt using Google Gemini provider", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-gemini-key";

    let capturedUrl = "";
    let capturedBody: any = null;

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedBody = JSON.parse(init?.body as string);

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
                        { name: "Air Mineral", price: 3500 },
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
    }) as any;

    const result = await parseReceiptWithLLM(INDOMARET_RECEIPT_FIXTURE, { preferredProvider: "gemini" });

    expect(capturedUrl).toContain("generativelanguage.googleapis.com");
    expect(capturedUrl).toContain("key=test-gemini-key");
    expect(capturedBody.generationConfig.responseMimeType).toBe("application/json");

    expect(result.storeName).toBe("INDOMARET POINT SUDIRMAN");
    expect(result.total).toBe(27500);
    expect(result.date).toBe("2026-11-02");
    expect(result.category).toBe("Belanja");
    expect(result.items.length).toBe(3);
    expect(result.provider).toBe("Google Gemini");
  });

  it("successfully parses receipt using OpenAI provider", async () => {
    process.env.VITE_OPENAI_API_KEY = "test-openai-key";

    let capturedHeaders: any = null;
    let capturedBody: any = null;

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedHeaders = init?.headers;
      capturedBody = JSON.parse(init?.body as string);

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  storeName: "STARBUCKS GI",
                  date: "2026-11-04",
                  total: 101200,
                  items: [
                    { name: "Caffe Latte Grande", price: 54000 },
                    { name: "Croissant Chocolate", price: 38000 },
                  ],
                  category: "Kuliner",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const result = await parseReceiptWithLLM(STARBUCKS_RECEIPT_FIXTURE, { preferredProvider: "openai" });

    expect(capturedHeaders["Authorization"]).toBe("Bearer test-openai-key");
    expect(capturedBody.response_format).toEqual({ type: "json_object" });
    expect(result.storeName).toBe("STARBUCKS GI");
    expect(result.total).toBe(101200);
    expect(result.category).toBe("Kuliner");
    expect(result.provider).toBe("OpenAI");
  });

  it("successfully parses receipt using OpenRouter provider", async () => {
    process.env.VITE_OPENROUTER_API_KEY = "test-openrouter-key";

    let capturedUrl = "";
    let capturedHeaders: any = null;

    globalThis.fetch = (async (url: string, init?: RequestInit) => {
      capturedUrl = url;
      capturedHeaders = init?.headers;

      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  storeName: "SPBU PERTAMINA",
                  date: "2026-11-05",
                  total: 250000,
                  items: [{ name: "Pertamax 92", price: 250000 }],
                  category: "Transport",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const result = await parseReceiptWithLLM(PERTAMINA_RECEIPT_FIXTURE, { preferredProvider: "openrouter" });

    expect(capturedUrl).toContain("openrouter.ai");
    expect(capturedHeaders["Authorization"]).toBe("Bearer test-openrouter-key");
    expect(result.storeName).toBe("SPBU PERTAMINA");
    expect(result.total).toBe(250000);
    expect(result.category).toBe("Transport");
    expect(result.provider).toBe("OpenRouter");
  });

  it("automatically retries OpenRouter call without response_format when model rejects json_object", async () => {
    process.env.VITE_OPENROUTER_API_KEY = "test-openrouter-key";

    let attemptCount = 0;
    let secondAttemptBody: any = null;

    globalThis.fetch = (async (_url: string, init?: RequestInit) => {
      attemptCount++;
      const body = JSON.parse(init?.body as string);
      if (attemptCount === 1) {
        expect(body.response_format).toBeDefined();
        return new Response(
          JSON.stringify({ error: { message: "Provider does not support response_format type json_object" } }),
          { status: 400, headers: { "Content-Type": "application/json" } }
        );
      }

      secondAttemptBody = body;
      return new Response(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  storeName: "OPENROUTER RETRY STORE",
                  date: "2026-11-09",
                  total: 80000,
                  items: [{ name: "Product", price: 80000 }],
                  category: "Belanja",
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    const result = await parseReceiptWithLLM("sample receipt", { preferredProvider: "openrouter" });

    expect(attemptCount).toBe(2);
    expect(secondAttemptBody.response_format).toBeUndefined();
    expect(result.storeName).toBe("OPENROUTER RETRY STORE");
    expect(result.total).toBe(80000);
  });

  it("gracefully falls back from failing Gemini to OpenAI when both keys exist", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-gemini-key";
    process.env.VITE_OPENAI_API_KEY = "test-openai-key";

    let callCount = 0;

    globalThis.fetch = (async (url: string) => {
      callCount++;
      if (url.includes("generativelanguage.googleapis.com")) {
        // Gemini fails with 429 Rate Limit
        return new Response(
          JSON.stringify({ error: { message: "Resource exhausted (rate limit exceeded)" } }),
          { status: 429, headers: { "Content-Type": "application/json" } }
        );
      }

      if (url.includes("api.openai.com")) {
        // OpenAI succeeds
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    storeName: "FALLBACK SUCCESS STORE",
                    date: "2026-11-02",
                    total: 50000,
                    items: [{ name: "Item", price: 50000 }],
                    category: "Kuliner",
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } }
        );
      }

      throw new Error(`Unexpected url: ${url}`);
    }) as any;

    const result = await parseReceiptWithLLM("sample receipt", { preferredProvider: "gemini" });

    expect(callCount).toBe(2);
    expect(result.storeName).toBe("FALLBACK SUCCESS STORE");
    expect(result.provider).toBe("OpenAI");
  });

  it("throws detailed error when all configured providers fail and local fallback is false", async () => {
    process.env.VITE_GEMINI_API_KEY = "test-gemini-key";
    process.env.VITE_OPENAI_API_KEY = "test-openai-key";

    globalThis.fetch = (async () => {
      return new Response(
        JSON.stringify({ error: { message: "Network timeout or service unavailable" } }),
        { status: 503, headers: { "Content-Type": "application/json" } }
      );
    }) as any;

    await expect(
      parseReceiptWithLLM("sample receipt", { allowLocalFallback: false })
    ).rejects.toThrow("Semua penyedia LLM gagal menganalisis struk");
  });
});

describe("Two-Stage Pipeline (OCR -> LLM)", () => {
  afterEach(() => {
    setCustomOCRHandler(null);
  });

  it("runs Stage 1 OCR then Stage 2 LLM and notifies progress callbacks", async () => {
    // Mock OCR stage
    setCustomOCRHandler(async (_source, options) => {
      options?.onProgress?.(50, "recognizing text");
      options?.onProgress?.(100, "done");
      return INDOMARET_RECEIPT_FIXTURE;
    });

    const progressUpdates: ScanProgress[] = [];

    const result = await processReceipt("data:image/png;base64,mockimage", {
      allowLocalFallback: true,
      onProgress: (p) => {
        progressUpdates.push(p);
      },
    });

    expect(result.storeName).toBe("INDOMARET POINT");
    expect(result.total).toBe(27500);

    // Verify progress sequence: ocr -> llm -> success
    const stages = progressUpdates.map((p) => p.stage);
    expect(stages).toContain("ocr");
    expect(stages).toContain("llm");
    expect(stages).toContain("success");

    const finalSuccess = progressUpdates.find((p) => p.stage === "success");
    expect(finalSuccess?.progress).toBe(100);
  });

  it("handles empty OCR text error properly in pipeline", async () => {
    setCustomOCRHandler(async () => {
      return ""; // No text found
    });

    await expect(
      processReceipt("data:image/png;base64,blank", { allowLocalFallback: true })
    ).rejects.toThrow("Teks struk tidak terdeteksi");
  });

  it("rejects falsy or empty image source before calling OCR", async () => {
    await expect(performOCR("")).rejects.toThrow("Gambar struk tidak valid atau tidak ditemukan.");
    await expect(performOCR("   ")).rejects.toThrow("Gambar struk tidak valid atau tidak ditemukan.");
    const emptyBlob = new Blob([]);
    await expect(performOCR(emptyBlob)).rejects.toThrow("Gambar struk tidak valid atau tidak ditemukan.");
  });

  it("invokes onOcrComplete callback with raw OCR text upon Stage 1 completion", async () => {
    let capturedRawOcr = "";
    setCustomOCRHandler(async () => "RAW OCR CONTENT FOR CACHE");

    await processReceipt("data:image/png;base64,mock", {
      allowLocalFallback: true,
      onOcrComplete: (raw) => {
        capturedRawOcr = raw;
      },
    });

    expect(capturedRawOcr).toBe("RAW OCR CONTENT FOR CACHE");
  });

  it("processReceipt in mode 'fast' bypasses LLM and extracts via heuristics with 'Mode Cepat (OCR Saja)' provider", async () => {
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);

    const progressUpdates: ScanProgress[] = [];
    const result = await processReceipt("data:image/png;base64,mockimage", {
      mode: "fast",
      onProgress: (p) => {
        progressUpdates.push(p);
      },
    });

    expect(result.storeName).toBe("INDOMARET POINT");
    expect(result.total).toBe(27500);
    expect(result.provider).toBe("Mode Cepat (OCR Saja)");

    // Verify progress sequence does NOT contain "llm" stage
    const stages = progressUpdates.map((p) => p.stage);
    expect(stages).toContain("ocr");
    expect(stages).not.toContain("llm");
    expect(stages).toContain("success");

    const finalSuccess = progressUpdates.find((p) => p.stage === "success");
    expect(finalSuccess?.progress).toBe(100);
  });

  it("processReceipt in mode 'smart' invokes Stage 2 LLM parsing", async () => {
    setCustomOCRHandler(async () => INDOMARET_RECEIPT_FIXTURE);
    process.env.VITE_GEMINI_API_KEY = "mock-key";

    const fetchSpy = (spyOn(globalThis, "fetch") as any).mockImplementation(async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      storeName: "INDOMARET AI SMART",
                      date: "2026-11-02",
                      total: 27500,
                      items: [],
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
    });

    const progressUpdates: ScanProgress[] = [];
    const result = await processReceipt("data:image/png;base64,mockimage", {
      mode: "smart",
      provider: "gemini",
      onProgress: (p) => {
        progressUpdates.push(p);
      },
    });

    expect(fetchSpy).toHaveBeenCalled();
    expect(result.storeName).toBe("INDOMARET AI SMART");
    expect(result.provider).toBe("Google Gemini");

    const stages = progressUpdates.map((p) => p.stage);
    expect(stages).toContain("ocr");
    expect(stages).toContain("llm");
    expect(stages).toContain("success");
  });
});

