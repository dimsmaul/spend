import type {
  ScannedReceipt,
  ScannedReceiptItem,
  LLMProvider,
  ProviderConfig,
} from "./types";

export const STANDARD_CATEGORIES = [
  "Kuliner",
  "Belanja",
  "Transport",
  "Tagihan",
  "Hiburan",
  "Kesehatan",
  "Investasi",
  "Lainnya",
] as const;

export type StandardCategory = typeof STANDARD_CATEGORIES[number];

/**
 * Normalizes environment variable retrieval across Vite and test runtimes.
 */
function getEnv(key: string): string | undefined {
  if (typeof import.meta !== "undefined" && (import.meta as any).env && (import.meta as any).env[key]) {
    return (import.meta as any).env[key];
  }
  if (typeof process !== "undefined" && process.env && process.env[key]) {
    return process.env[key];
  }
  return undefined;
}

/**
 * Returns a list of configured LLM providers based on environment variables.
 */
export function getConfiguredProviders(): ProviderConfig[] {
  const providers: ProviderConfig[] = [];
  const geminiKey = getEnv("VITE_GEMINI_API_KEY");
  const openaiKey = getEnv("VITE_OPENAI_API_KEY");
  const openrouterKey = getEnv("VITE_OPENROUTER_API_KEY");

  if (geminiKey && geminiKey.trim()) {
    providers.push({
      provider: "gemini",
      apiKey: geminiKey.trim(),
      name: "Google Gemini",
      defaultModel: getEnv("VITE_GEMINI_MODEL") || "gemini-1.5-flash",
    });
  }

  if (openaiKey && openaiKey.trim()) {
    providers.push({
      provider: "openai",
      apiKey: openaiKey.trim(),
      name: "OpenAI",
      defaultModel: getEnv("VITE_OPENAI_MODEL") || "gpt-4o-mini",
    });
  }

  if (openrouterKey && openrouterKey.trim()) {
    providers.push({
      provider: "openrouter",
      apiKey: openrouterKey.trim(),
      name: "OpenRouter",
      defaultModel: getEnv("VITE_OPENROUTER_MODEL") || "google/gemini-flash-1.5",
    });
  }

  return providers;
}

/**
 * Checks if at least one LLM provider has an API key configured.
 */
export function hasConfiguredLLMProvider(): boolean {
  return getConfiguredProviders().length > 0;
}

/**
 * Generates the system prompt for receipt extraction.
 */
function buildSystemPrompt(today: string): string {
  return `Anda adalah asisten AI parser struk transaksi (receipt scanner) untuk aplikasi keuangan Spend.
Tugas Anda adalah membaca teks mentah hasil OCR dari struk fisik/digital dan mengekstrak data terstruktur dalam format JSON murni.

Format JSON yang WAJIB dikembalikan:
{
  "storeName": "Nama Toko / Merchant / Usaha",
  "date": "YYYY-MM-DD",
  "total": 100000,
  "items": [
    { "name": "Nama Item", "price": 50000 }
  ],
  "category": "Kuliner" | "Belanja" | "Transport" | "Tagihan" | "Hiburan" | "Kesehatan" | "Investasi" | "Lainnya"
}

Panduan Kategori Pengeluaran:
- Kuliner: Kafe, restoran, warung makan, jajanan, kopi, makanan ringan, fast food.
- Belanja: Minimarket (Indomaret, Alfamart), supermarket, pakaian, kebutuhan rumah tangga.
- Transport: Bensin/BBM (Pertamina, Shell), parkir, tol, ojol, tiket kereta/pesawat.
- Tagihan: Listrik PLN, air PDAM, internet, pulsa, langganan aplikasi.
- Hiburan: Bioskop, tiket konser, karaoke, game, hobi.
- Kesehatan: Apotek, obat, klinik, rumah sakit, vitamin.
- Investasi: Pembelian emas, reksadana, saham, kripto.
- Lainnya: Jika tidak ada kategori yang sesuai.

Aturan Validasi:
1. Kembalikan HANYA format JSON valid tanpa format markdown tambahan atau penjelasan.
2. 'total' dan 'price' harus berupa angka integer murni tanpa 'Rp', titik, atau koma.
3. 'date' harus berformat ISO (YYYY-MM-DD). Jika tahun atau tanggal tidak terbaca, gunakan tanggal hari ini: ${today}.
4. Bersihkan noise OCR dari nama item dan nama toko.
5. JANGAN masukkan baris PPN/PB1, pajak, service charge, diskon, pembulatan, uang tunai/bayar, kembalian, atau baris Total ke dalam array 'items'.`;
}

/**
 * Parses and sanitizes JSON string output from an LLM.
 */
export function extractJsonFromText(rawText: string): any {
  const trimmed = rawText.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    // Strip markdown code fences if present (e.g. ```json ... ```)
    const codeFenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (codeFenceMatch && codeFenceMatch[1]) {
      try {
        return JSON.parse(codeFenceMatch[1].trim());
      } catch {
        // Continue to brace finder
      }
    }

    // Attempt to locate outermost { and }
    const firstBrace = trimmed.indexOf("{");
    const lastBrace = trimmed.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
      const jsonCandidate = trimmed.substring(firstBrace, lastBrace + 1);
      return JSON.parse(jsonCandidate);
    }

    throw new Error("Respon AI tidak mengandung format JSON yang valid.");
  }
}

/**
 * Maps arbitrary category name strings to one of the standard categories.
 */
export function normalizeCategory(categoryStr?: string): StandardCategory {
  if (!categoryStr) return "Kuliner";
  const cat = categoryStr.trim().toLowerCase();

  if (
    cat.includes("belanja") ||
    cat.includes("grocer") ||
    cat.includes("supermarket") ||
    cat.includes("minimarket") ||
    cat.includes("market") ||
    cat.includes("shop") ||
    cat.includes("mart") ||
    cat.includes("pasar") ||
    cat.includes("retail") ||
    cat.includes("buku") ||
    cat.includes("pakaian") ||
    cat.includes("fashion") ||
    cat.includes("baju") ||
    cat.includes("elektronik")
  ) {
    return "Belanja";
  }

  if (
    cat.includes("makan") ||
    cat.includes("minum") ||
    cat.includes("kuliner") ||
    cat.includes("kopi") ||
    cat.includes("coffee") ||
    cat.includes("cafe") ||
    cat.includes("resto") ||
    cat.includes("restaurant") ||
    cat.includes("food") ||
    cat.includes("drink") ||
    cat.includes("snack")
  ) {
    return "Kuliner";
  }

  if (
    cat.includes("transport") ||
    cat.includes("bensin") ||
    cat.includes("bbm") ||
    cat.includes("pertamina") ||
    cat.includes("shell") ||
    cat.includes("parkir") ||
    cat.includes("tol") ||
    cat.includes("ojol") ||
    cat.includes("taksi") ||
    cat.includes("taxi") ||
    cat.includes("kereta") ||
    cat.includes("pesawat")
  ) {
    return "Transport";
  }

  if (
    cat.includes("tagihan") ||
    cat.includes("util") ||
    cat.includes("listrik") ||
    cat.includes("pln") ||
    cat.includes("pdam") ||
    cat.includes("pulsa") ||
    cat.includes("internet") ||
    cat.includes("telepon")
  ) {
    return "Tagihan";
  }

  if (
    cat.includes("hiburan") ||
    cat.includes("hobi") ||
    cat.includes("bioskop") ||
    cat.includes("game") ||
    cat.includes("film") ||
    cat.includes("wisata")
  ) {
    return "Hiburan";
  }

  if (
    cat.includes("sehat") ||
    cat.includes("medis") ||
    cat.includes("obat") ||
    cat.includes("apotek") ||
    cat.includes("dokter") ||
    cat.includes("klinik") ||
    cat.includes("rumah sakit")
  ) {
    return "Kesehatan";
  }

  if (
    cat.includes("invest") ||
    cat.includes("tabung") ||
    cat.includes("saham") ||
    cat.includes("emas") ||
    cat.includes("reksa") ||
    cat.includes("kripto") ||
    cat.includes("deposito")
  ) {
    return "Investasi";
  }

  return "Lainnya";
}

export const MONTH_NAMES_PATTERN =
  "(?:jan(?:uari|uary)?|feb(?:ruari|ruary)?|pebruari|mar(?:et|ch)?|apr(?:il)?|mei|may|jun(?:i|e)?|jul(?:i|y)?|ag(?:ustus|u|s)?|aug(?:ust)?|sep(?:t(?:ember)?)?|okt(?:ober)?|oct(?:ober)?|no[vp](?:ember)?|des(?:ember)?|dec(?:ember)?)";

export const RECEIPT_DATE_REGEX = new RegExp(
  `(\\d{1,2})[/.-](\\d{1,2})[/.-](\\d{2,4})|(\\d{4})[/.-](\\d{1,2})[/.-](\\d{1,2})|(\\d{1,2})(?:st|nd|rd|th)?[\\s\\-./]+${MONTH_NAMES_PATTERN}[\\s\\-./]+(\\d{2,4})|${MONTH_NAMES_PATTERN}[\\s\\-./]+(\\d{1,2})(?:st|nd|rd|th)?[\\s,]+(\\d{2,4})`,
  "i"
);

const MONTH_MAP: Record<string, string> = {
  jan: "01", januari: "01", january: "01",
  feb: "02", februari: "02", pebruari: "02", february: "02",
  mar: "03", maret: "03", march: "03",
  apr: "04", april: "04",
  mei: "05", may: "05",
  jun: "06", juni: "06", june: "06",
  jul: "07", juli: "07", july: "07",
  ags: "08", agustus: "08", aug: "08", august: "08",
  sep: "09", sept: "09", september: "09",
  okt: "10", oktober: "10", oct: "10", october: "10",
  nov: "11", nop: "11", november: "11", nopember: "11",
  des: "12", desember: "12", dec: "12", december: "12",
};

/**
 * Validates and parses a date string into ISO YYYY-MM-DD. Returns null if invalid.
 */
export function parseNormalizedDate(dateStr?: string): string | null {
  if (!dateStr || typeof dateStr !== "string") return null;

  let trimmed = dateStr.trim();
  // Strip time portion if present (supports colons and Indonesian dots, e.g. "14:35:00", "14.35", "14.35 WIB", "pk. 14:35", "pukul 14.35")
  trimmed = trimmed.replace(/[T\s,]+(?:pukul|jam|pk\.?|wib|wita|wit)?\s*\d{1,2}[:.]\d{2}(?:[:.]\d{2})?.*$/i, "").trim();
  // Also strip leading time words if present
  trimmed = trimmed.replace(/^(?:pukul|jam|pk\.?)\s+/i, "").trim();

  // YYYY-MM-DD
  const ymdMatch = trimmed.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymdMatch) {
    const year = ymdMatch[1];
    const month = ymdMatch[2].padStart(2, "0");
    const day = ymdMatch[3].padStart(2, "0");
    const mNum = parseInt(month, 10);
    const dNum = parseInt(day, 10);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  // DD-MM-YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, "0");
    const month = dmyMatch[2].padStart(2, "0");
    const year = dmyMatch[3];
    const mNum = parseInt(month, 10);
    const dNum = parseInt(day, 10);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  // DD-MM-YY
  const dmyShort = trimmed.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2})$/);
  if (dmyShort) {
    const day = dmyShort[1].padStart(2, "0");
    const month = dmyShort[2].padStart(2, "0");
    const year = `20${dmyShort[3]}`;
    const mNum = parseInt(month, 10);
    const dNum = parseInt(day, 10);
    if (mNum >= 1 && mNum <= 12 && dNum >= 1 && dNum <= 31) {
      return `${year}-${month}-${day}`;
    }
  }

  // Month Day Year: e.g. "November 9, 2026", "Nov 09 2026", "Nov 9, 26"
  const mdyMatch = trimmed.match(/^([a-zA-Z]+)[\s\-./]+(\d{1,2})(?:st|nd|rd|th)?[\s,]+(\d{2,4})$/);
  if (mdyMatch) {
    const mName = mdyMatch[1].toLowerCase();
    const day = mdyMatch[2].padStart(2, "0");
    let year = mdyMatch[3];
    if (year.length === 2) year = `20${year}`;
    if (MONTH_MAP[mName]) {
      const dNum = parseInt(day, 10);
      if (dNum >= 1 && dNum <= 31) {
        return `${year}-${MONTH_MAP[mName]}-${day}`;
      }
    }
  }

  // Textual months: e.g. "10 November 2026", "10-Nop-2026", "10 Nopember 2026", "5 Jan 26", "9th November 2026"
  const textMatch = trimmed.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s\-./]+([a-zA-Z]+)[\s\-./,]+(\d{2,4})$/);
  if (textMatch) {
    const day = textMatch[1].padStart(2, "0");
    const mName = textMatch[2].toLowerCase();
    let year = textMatch[3];
    if (year.length === 2) year = `20${year}`;
    if (MONTH_MAP[mName]) {
      const dNum = parseInt(day, 10);
      if (dNum >= 1 && dNum <= 31) {
        return `${year}-${MONTH_MAP[mName]}-${day}`;
      }
    }
  }

  return null;
}

/**
 * Parses and sanitizes date strings into YYYY-MM-DD, falling back to today if invalid.
 */
export function normalizeDate(dateStr?: string): string {
  const parsed = parseNormalizedDate(dateStr);
  if (parsed) return parsed;
  return new Date().toISOString().split("T")[0];
}

/**
 * Parses number strings (handles IDR thousands separator dots or commas), to the cent.
 */
export function normalizePrice(value: any): number {
  if (typeof value === "number") {
    return Math.max(0, Math.round(value * 100) / 100);
  }
  if (!value) return 0;

  let str = String(value).trim();
  if (!str) return 0;

  // Extract the primary price/amount token if text or notes (e.g. "Rp. 15.000 (Disc. 10%)" or "25.000,-") are present
  const priceTokenMatch = str.match(/(?:RP\.?\s*)?([0-9]{1,3}(?:[.,][0-9]{3})+(?:[.,][0-9]{2})?|[0-9]+(?:[.,][0-9]+)?)/i);
  if (priceTokenMatch && priceTokenMatch[1]) {
    str = priceTokenMatch[1];
  } else {
    str = str.replace(/[^0-9,.-]/g, "");
  }

  if (!str) return 0;

  let clean = str;
  const hasDot = clean.includes(".");
  const hasComma = clean.includes(",");

  if (hasDot && hasComma) {
    if (clean.lastIndexOf(".") < clean.lastIndexOf(",")) {
      // 15.000,00 -> dot is thousands, comma is decimal
      clean = clean.replace(/\./g, "").replace(",", ".");
    } else {
      // 15,000.00 -> comma is thousands, dot is decimal
      clean = clean.replace(/,/g, "");
    }
  } else if (hasComma) {
    const parts = clean.split(",");
    if (parts.length > 2) {
      // 1,500,000 -> multiple commas are thousands
      clean = clean.replace(/,/g, "");
    } else if (parts[1].length === 3) {
      // 15,000 -> single comma followed by 3 digits is thousands
      clean = clean.replace(/,/g, "");
    } else {
      // 15000,50 -> decimal comma
      clean = clean.replace(",", ".");
    }
  } else if (hasDot) {
    const parts = clean.split(".");
    if (parts.length > 2) {
      // 1.500.000 -> multiple dots are thousands
      clean = clean.replace(/\./g, "");
    } else if (parts[1].length === 3) {
      // 15.000 -> single dot followed by 3 digits is thousands
      clean = clean.replace(/\./g, "");
    }
  }

  const num = parseFloat(clean);
  // to the cent: wallets in other currencies have them (USD 12.50)
  return isNaN(num) ? 0 : Math.max(0, Math.round(num * 100) / 100);
}

/**
 * Validates and standardizes a parsed receipt object.
 */
export function standardizeReceipt(
  parsed: any,
  rawText: string,
  providerName?: string,
  modelName?: string
): ScannedReceipt {
  let target = parsed;
  if (Array.isArray(target)) {
    target = target[0] || {};
  }
  if (target && typeof target === "object") {
    if (target.receipt && typeof target.receipt === "object" && !Array.isArray(target.receipt)) {
      target = target.receipt;
    } else if (target.data && typeof target.data === "object" && !Array.isArray(target.data)) {
      target = target.data;
    } else if (target.transaction && typeof target.transaction === "object" && !Array.isArray(target.transaction)) {
      target = target.transaction;
    } else if (target.result && typeof target.result === "object" && !Array.isArray(target.result)) {
      target = target.result;
    } else if (target.response && typeof target.response === "object" && !Array.isArray(target.response)) {
      target = target.response;
    }
  }

  const rawStoreName =
    target?.storeName ||
    target?.store_name ||
    target?.merchant ||
    target?.merchantName ||
    target?.merchant_name ||
    target?.vendor ||
    target?.toko ||
    target?.nama_toko ||
    target?.nama_merchant;
  const storeName = (rawStoreName && String(rawStoreName).trim()) || "Struk Transaksi";

  const rawDate =
    target?.date ||
    target?.transactionDate ||
    target?.transaction_date ||
    target?.tanggal;
  const date = normalizeDate(rawDate);

  const rawTotal =
    target?.total ??
    target?.totalAmount ??
    target?.total_amount ??
    target?.grandTotal ??
    target?.grand_total ??
    target?.amount;
  let total = normalizePrice(rawTotal);

  const candidateItems: any =
    target?.items ??
    target?.lineItems ??
    target?.line_items ??
    target?.products ??
    target?.barang;

  let rawItems: any[] = [];
  if (Array.isArray(candidateItems)) {
    rawItems = candidateItems;
  } else if (candidateItems && typeof candidateItems === "object") {
    if (candidateItems.name || candidateItems.item || candidateItems.price || candidateItems.harga) {
      rawItems = [candidateItems];
    } else {
      rawItems = Object.values(candidateItems);
    }
  }

  const items: ScannedReceiptItem[] = rawItems
    .map((item: any): { name: string; price: number; hasRealName: boolean } => {
      const rawName =
        item?.name ||
        item?.item ||
        item?.item_name ||
        item?.product ||
        item?.product_name ||
        item?.description ||
        item?.nama ||
        item?.nama_barang ||
        item?.nama_item
          ? String(
              item?.name ||
              item?.item ||
              item?.item_name ||
              item?.product ||
              item?.product_name ||
              item?.description ||
              item?.nama ||
              item?.nama_barang ||
              item?.nama_item
            ).trim()
          : "";
      const price = normalizePrice(
        item?.price ??
        item?.amount ??
        item?.total ??
        item?.total_price ??
        item?.subtotal ??
        item?.cost ??
        item?.harga ??
        item?.nilai
      );
      return {
        name: rawName || "Item",
        price,
        hasRealName: rawName.length > 0,
      };
    })
    .filter((it: { name: string; price: number; hasRealName: boolean }) => {
      if (it.price <= 0 && !it.hasRealName) return false;
      const upperName = it.name.toUpperCase();
      // Exclude total/subtotal lines, taxes, fees, rounding, or payment tender erroneously included as purchased line items
      if (
        upperName === "TOTAL" ||
        upperName === "SUBTOTAL" ||
        upperName === "SUB TOTAL" ||
        upperName === "GRAND TOTAL" ||
        upperName === "TOTAL HARGA" ||
        upperName === "TOTAL BAYAR" ||
        upperName.startsWith("PPN") ||
        upperName.startsWith("PB1") ||
        upperName.startsWith("TAX") ||
        upperName.startsWith("PAJAK") ||
        upperName.startsWith("SERVICE CHARGE") ||
        upperName.startsWith("SERVICE FEE") ||
        upperName.startsWith("BIAYA LAYANAN") ||
        upperName.startsWith("DELIVERY FEE") ||
        upperName.startsWith("ONGKIR") ||
        upperName.startsWith("PEMBULATAN") ||
        upperName.startsWith("ROUNDING") ||
        upperName.startsWith("DISKON") ||
        upperName.startsWith("POTONGAN") ||
        upperName.startsWith("TUNAI") ||
        upperName.startsWith("BAYAR") ||
        upperName.startsWith("CASH") ||
        upperName.startsWith("KEMBALI") ||
        upperName.startsWith("KEMBALIAN") ||
        upperName.startsWith("CHANGE")
      ) {
        return false;
      }
      return true;
    })
    .map(({ name, price }: { name: string; price: number }) => ({ name, price }));

  if (total <= 0 && items.length > 0) {
    total = items.reduce((acc, it) => acc + it.price, 0);
  }

  const rawCategory =
    target?.category ||
    target?.kategori ||
    target?.expense_category ||
    target?.expenseCategory;
  const category = normalizeCategory(rawCategory);

  return {
    storeName,
    date,
    total,
    items,
    category,
    rawText,
    provider: providerName,
    model: modelName,
  };
}

/**
 * Calls Google Gemini REST API.
 */
async function callGemini(
  config: ProviderConfig,
  rawText: string,
  systemPrompt: string
): Promise<any> {
  const cleanModel = config.defaultModel.replace(/^models\//, "");
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent?key=${config.apiKey}`;
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: `${systemPrompt}\n\nTeks Struk Mentah:\n"""\n${rawText}\n"""` },
          ],
        },
      ],
      generationConfig: {
        responseMimeType: "application/json",
      },
    }),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const message = errBody?.error?.message || `Status HTTP ${response.status} (${response.statusText})`;
    throw new Error(`Google Gemini API error: ${message}`);
  }

  const data = await response.json();
  const candidate = data?.candidates?.[0];
  const textOutput = candidate?.content?.parts?.[0]?.text;
  if (!textOutput) {
    const blockReason = data?.promptFeedback?.blockReason;
    const finishReason = candidate?.finishReason;
    const reason = blockReason || (finishReason && finishReason !== "STOP" ? finishReason : "");
    throw new Error(
      `Google Gemini tidak mengembalikan teks hasil analisis${reason ? ` (alasan: ${reason})` : ""}.`
    );
  }

  return extractJsonFromText(textOutput);
}

/**
 * Calls OpenAI REST API.
 */
async function callOpenAI(
  config: ProviderConfig,
  rawText: string,
  systemPrompt: string
): Promise<any> {
  const url = "https://api.openai.com/v1/chat/completions";
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
    },
    body: JSON.stringify({
      model: config.defaultModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Teks Struk Mentah:\n"""\n${rawText}\n"""` },
      ],
      response_format: { type: "json_object" },
      temperature: 0.1,
    }),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const message = errBody?.error?.message || `Status HTTP ${response.status} (${response.statusText})`;
    throw new Error(`OpenAI API error: ${message}`);
  }

  const data = await response.json();
  const textOutput = data?.choices?.[0]?.message?.content;
  if (!textOutput) {
    throw new Error("OpenAI tidak mengembalikan teks hasil analisis.");
  }

  return extractJsonFromText(textOutput);
}

/**
 * Calls OpenRouter REST API.
 */
async function callOpenRouter(
  config: ProviderConfig,
  rawText: string,
  systemPrompt: string
): Promise<any> {
  const url = "https://openrouter.ai/api/v1/chat/completions";
  const makeBody = (includeResponseFormat: boolean) => {
    const payload: any = {
      model: config.defaultModel,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: `Teks Struk Mentah:\n"""\n${rawText}\n"""` },
      ],
      temperature: 0.1,
    };
    if (includeResponseFormat) {
      payload.response_format = { type: "json_object" };
    }
    return JSON.stringify(payload);
  };

  let response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${config.apiKey}`,
      "X-Title": "Spend Receipt Scanner",
    },
    body: makeBody(true),
  });

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    const message = errBody?.error?.message || `Status HTTP ${response.status} (${response.statusText})`;

    // If the OpenRouter model/provider rejects response_format, retry without it
    if (
      message.toLowerCase().includes("response_format") ||
      message.toLowerCase().includes("json_object") ||
      message.toLowerCase().includes("schema")
    ) {
      response = await fetch(url, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`,
          "X-Title": "Spend Receipt Scanner",
        },
        body: makeBody(false),
      });

      if (!response.ok) {
        const retryErr = await response.json().catch(() => ({}));
        const retryMsg = retryErr?.error?.message || `Status HTTP ${response.status} (${response.statusText})`;
        throw new Error(`OpenRouter API error: ${retryMsg}`);
      }
    } else {
      throw new Error(`OpenRouter API error: ${message}`);
    }
  }

  const data = await response.json();
  const textOutput = data?.choices?.[0]?.message?.content;
  if (!textOutput) {
    throw new Error("OpenRouter tidak mengembalikan teks hasil analisis.");
  }

  return extractJsonFromText(textOutput);
}

/**
 * Heuristic/Rule-based receipt parser for Indonesian receipts.
 * Serves as a deterministic offline fallback or fixture processor.
 */
export function parseReceiptHeuristic(rawText: string): ScannedReceipt {
  const lines = rawText
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  // Store name heuristics: take first reasonable line (ignoring greetings, metadata headers, addresses)
  let storeName = "Struk Belanja";
  for (let i = 0; i < Math.min(lines.length, 10); i++) {
    const line = lines[i];
    const upper = line.toUpperCase();
    if (
      !upper.includes("SELAMAT") &&
      !upper.includes("STRUK") &&
      !upper.includes("RECEIPT") &&
      !upper.includes("TANGGAL") &&
      !upper.includes("DATE") &&
      !upper.startsWith("JL") &&
      !upper.startsWith("JALAN") &&
      !upper.startsWith("RUKO") &&
      !upper.startsWith("KOMPLEK") &&
      !upper.startsWith("GEDUNG") &&
      !upper.includes("TELP") &&
      !upper.includes("TELEPON") &&
      !upper.includes("PHONE") &&
      !upper.includes("KASIR") &&
      !upper.includes("NPWP") &&
      !upper.startsWith("NO.") &&
      !upper.startsWith("NO :") &&
      !upper.startsWith("NOMOR") &&
      !upper.includes("WWW.") &&
      !upper.includes("HTTP") &&
      !upper.includes(".COM") &&
      !upper.includes("TOTAL") &&
      !upper.includes("BAYAR") &&
      !upper.includes("PEMBELIAN") &&
      !upper.includes("TRANSAKSI") &&
      line.length >= 3 &&
      !/^\d+$/.test(line.replace(/[\s.-]/g, "")) &&
      !RECEIPT_DATE_REGEX.test(line)
    ) {
      if (
        lines[i + 1] &&
        (lines[i + 1].toUpperCase().includes("PERTAMINA") ||
          lines[i + 1].toUpperCase().includes("INDOMARET") ||
          lines[i + 1].toUpperCase().includes("ALFAMART"))
      ) {
        storeName = `${line} - ${lines[i + 1]}`;
      } else {
        storeName = line;
      }
      break;
    }
  }

  // Date heuristics: search for valid dates matching RECEIPT_DATE_REGEX
  let date = new Date().toISOString().split("T")[0];
  for (const line of lines) {
    const match = line.match(RECEIPT_DATE_REGEX);
    if (match) {
      const parsedDate = parseNormalizedDate(match[0]);
      if (parsedDate) {
        date = parsedDate;
        break;
      }
    }
  }

  // Total amount & items heuristics
  let grandTotal = 0;
  let normalTotal = 0;
  let subTotal = 0;
  const items: ScannedReceiptItem[] = [];

  for (const line of lines) {
    const upper = line.toUpperCase();

    // Check if line indicates payment tender or change (TUNAI, CASH, KEMBALI, QRIS, etc.)
    const isTenderOrChange =
      upper.includes("KEMBALIAN") ||
      upper.includes("KEMBALI") ||
      upper.includes("CHANGE") ||
      upper.includes("TUNAI") ||
      upper.includes("CASH") ||
      upper.includes("DEBIT") ||
      upper.includes("QRIS") ||
      upper.includes("KARTU") ||
      upper.includes("SISA") ||
      upper.includes("BAYAR");

    const isNonProductLine =
      upper.includes("TOTAL") ||
      upper.includes("JUMLAH") ||
      upper.includes("SUBTOTAL") ||
      upper.includes("SUB TOTAL") ||
      upper.includes("PPN") ||
      upper.includes("PB1") ||
      upper.includes("PAJAK") ||
      upper.includes("TAX") ||
      upper.includes("SERVICE CHARGE") ||
      upper.includes("SERVICE FEE") ||
      upper.includes("SERVICE") ||
      upper.includes("BIAYA LAYANAN") ||
      upper.includes("DELIVERY FEE") ||
      upper.includes("ONGKIR") ||
      upper.includes("PEMBULATAN") ||
      upper.includes("ROUNDING") ||
      upper.includes("DISKON") ||
      upper.includes("POTONGAN") ||
      upper.includes("VOUCHER") ||
      upper.includes("PROMO") ||
      upper.includes("TIP") ||
      upper.includes("TELP") ||
      upper.includes("TELEPON") ||
      upper.includes("PHONE") ||
      upper.includes("KASIR") ||
      upper.includes("CASHIER") ||
      upper.includes("OPERATOR") ||
      upper.includes("STRUK") ||
      upper.includes("INVOICE") ||
      upper.includes("ORDER") ||
      upper.includes("NPWP") ||
      upper.includes("HARGA/LITER") ||
      upper.includes("JUMLAH LITER") ||
      upper.startsWith("SPBU ") ||
      upper.startsWith("JL.") ||
      upper.startsWith("JALAN") ||
      upper.includes("TERIMA KASIH") ||
      upper.includes("THANK YOU");

    if (!isTenderOrChange) {
      // Find candidate total amount: prioritize explicit "RP" or trailing price number
      const rpMatch = line.match(/RP\.?\s*([0-9.,]+)/i);
      const trailingMatch = line.match(/([0-9]+(?:[.,][0-9]+)*)\s*(?:,-\s*)?$/i);
      const candidateStr = rpMatch ? rpMatch[1] : (trailingMatch ? trailingMatch[1] : null);
      if (candidateStr) {
        const candidate = normalizePrice(candidateStr);
        if (candidate > 0) {
          if (
            upper.includes("GRAND TOTAL") ||
            upper.includes("TOTAL AKHIR") ||
            upper.includes("TOTAL BAYAR") ||
            upper.includes("TOTAL BELANJA") ||
            upper.includes("TOTAL TAGIHAN")
          ) {
            grandTotal = candidate;
          } else if (upper.includes("TOTAL") || upper.includes("JUMLAH")) {
            normalTotal = Math.max(normalTotal, candidate);
          } else if (upper.includes("SUBTOTAL") || upper.includes("SUB TOTAL")) {
            subTotal = Math.max(subTotal, candidate);
          }
        }
      }
    }

    if (!isTenderOrChange && !isNonProductLine && !RECEIPT_DATE_REGEX.test(line)) {
      // Line item: text followed by a price
      const itemMatch = line.match(/^(.+?)\s+(?:RP\.?\s*)?([0-9.,]{3,})\s*(?:,-\s*)?$/i);
      if (itemMatch && itemMatch[1].length > 2) {
        let name = itemMatch[1].trim();
        // Skip label lines ending with colon (e.g. TELP:, KASIR:, NO:)
        if (!name.endsWith(":")) {
          // Remove leading item list numbering: e.g. "1. ", "1) ", "1 - "
          name = name.replace(/^[0-9]+[.)-]\s*/, "");
          // Remove unit price / quantity annotations: e.g. "@12.000", "2X 7.500", "2 x 7.500", "* 7.500"
          name = name.replace(/(?:@\s*[0-9.,]+|[0-9]+\s*[xX*]\s*[0-9.,]+|[xX*]\s*[0-9.,]+)\s*$/, "").trim();
          const price = normalizePrice(itemMatch[2]);
          // Ignore telephone numbers or transaction identifiers matching as prices
          if (price > 0 && price < 50000000) {
            items.push({ name, price });
          }
        }
      }
    }
  }

  let total = grandTotal || normalTotal || subTotal || 0;
  if (total <= 0 && items.length > 0) {
    total = items.reduce((sum, item) => sum + item.price, 0);
  }

  // Category heuristics based on keywords in store name or text
  const fullText = (storeName + " " + rawText).toLowerCase();
  let category: StandardCategory = "Lainnya";
  if (
    fullText.includes("indomaret") ||
    fullText.includes("alfamart") ||
    fullText.includes("superindo") ||
    fullText.includes("hypermart") ||
    fullText.includes("toserba") ||
    fullText.includes("minimarket") ||
    fullText.includes("supermarket") ||
    fullText.includes("gramedia") ||
    fullText.includes("uniqlo") ||
    fullText.includes("zara") ||
    fullText.includes("ace hardware") ||
    fullText.includes("mitra10") ||
    fullText.includes("matahari") ||
    fullText.includes("toko buku") ||
    fullText.includes("pakaian") ||
    fullText.includes("fashion") ||
    fullText.includes("sepatu") ||
    fullText.includes("baju") ||
    fullText.includes("elektronik")
  ) {
    category = "Belanja";
  } else if (
    fullText.includes("pertamina") ||
    fullText.includes("spbu") ||
    fullText.includes("shell") ||
    fullText.includes("pertamax") ||
    fullText.includes("solar") ||
    fullText.includes("bensin") ||
    fullText.includes("parkir") ||
    fullText.includes("tol") ||
    fullText.includes("grab") ||
    fullText.includes("gojek") ||
    fullText.includes("bluebird") ||
    fullText.includes("taksi") ||
    fullText.includes("transjakarta") ||
    fullText.includes("mrt") ||
    fullText.includes("lrt") ||
    fullText.includes("kereta") ||
    fullText.includes("commuter") ||
    fullText.includes("tiket")
  ) {
    category = "Transport";
  } else if (
    fullText.includes("apotek") ||
    fullText.includes("kimia farma") ||
    fullText.includes("obat") ||
    fullText.includes("farmasi") ||
    fullText.includes("klinik") ||
    fullText.includes("rumah sakit") ||
    fullText.includes("dokter") ||
    fullText.includes("prodia") ||
    fullText.includes("optik")
  ) {
    category = "Kesehatan";
  } else if (
    fullText.includes("pln") ||
    fullText.includes("listrik") ||
    fullText.includes("pdam") ||
    fullText.includes("indihome") ||
    fullText.includes("pulsa") ||
    fullText.includes("telkomsel") ||
    fullText.includes("indosat") ||
    fullText.includes("smartfren") ||
    fullText.includes("biznet") ||
    fullText.includes("bpjs")
  ) {
    category = "Tagihan";
  } else if (
    fullText.includes("cinema") ||
    fullText.includes("xxi") ||
    fullText.includes("bioskop") ||
    fullText.includes("cgv") ||
    fullText.includes("timezone") ||
    fullText.includes("karaoke") ||
    fullText.includes("game")
  ) {
    category = "Hiburan";
  } else if (
    fullText.includes("kopi") ||
    fullText.includes("coffee") ||
    fullText.includes("cafe") ||
    fullText.includes("kafe") ||
    fullText.includes("resto") ||
    fullText.includes("restaurant") ||
    fullText.includes("warung") ||
    fullText.includes("bakso") ||
    fullText.includes("mie") ||
    fullText.includes("nasi") ||
    fullText.includes("ayam") ||
    fullText.includes("burger") ||
    fullText.includes("pizza") ||
    fullText.includes("snack") ||
    fullText.includes("makan") ||
    fullText.includes("minum") ||
    fullText.includes("kuliner")
  ) {
    category = "Kuliner";
  } else if (items.length > 0) {
    category = "Belanja";
  }

  // Fallback for fuel receipts without tabular item prices
  if (category === "Transport" && items.length === 0) {
    for (const line of lines) {
      const upper = line.toUpperCase();
      if (
        upper.includes("PERTAMAX") ||
        upper.includes("PERTALITE") ||
        upper.includes("SOLAR") ||
        upper.includes("DEXLITE") ||
        upper.includes("SHELL") ||
        upper.includes("BBM") ||
        upper.includes("BENSIN")
      ) {
        const cleanedName = line.replace(/^(?:PRODUK\s*:?|[0-9]+\s+)/i, "").trim();
        items.push({ name: cleanedName || line, price: total });
        break;
      }
    }
  }

  return {
    storeName,
    date,
    total,
    items,
    category,
    rawText,
    provider: "Heuristic Local Parser",
  };
}

/**
 * Main function to parse structured receipt data using configured LLMs with fallback.
 */
export async function parseReceiptWithLLM(
  rawText: string,
  options?: {
    preferredProvider?: LLMProvider;
    allowLocalFallback?: boolean;
    onProviderAttempt?: (providerName: string) => void;
  }
): Promise<ScannedReceipt> {
  const trimmedText = rawText?.trim();
  if (!trimmedText) {
    throw new Error("Teks struk kosong. Tidak ada data yang dapat dianalisis oleh AI.");
  }

  const configured = getConfiguredProviders();

  // If no providers are configured
  if (configured.length === 0) {
    if (options?.allowLocalFallback) {
      return parseReceiptHeuristic(trimmedText);
    }
    throw new Error(
      "Tidak ada API Key LLM yang terkonfigurasi. Harap konfigurasi VITE_GEMINI_API_KEY, VITE_OPENAI_API_KEY, atau VITE_OPENROUTER_API_KEY pada file .env."
    );
  }

  // Sort candidate providers: preferred provider first if specified
  const candidates = [...configured].sort((a, b) => {
    if (options?.preferredProvider) {
      if (a.provider === options.preferredProvider) return -1;
      if (b.provider === options.preferredProvider) return 1;
    }
    return 0;
  });

  const today = new Date().toISOString().split("T")[0];
  const systemPrompt = buildSystemPrompt(today);
  const failureErrors: string[] = [];

  for (const config of candidates) {
    try {
      options?.onProviderAttempt?.(config.name);

      let rawJsonResult: any;
      if (config.provider === "gemini") {
        rawJsonResult = await callGemini(config, trimmedText, systemPrompt);
      } else if (config.provider === "openai") {
        rawJsonResult = await callOpenAI(config, trimmedText, systemPrompt);
      } else if (config.provider === "openrouter") {
        rawJsonResult = await callOpenRouter(config, trimmedText, systemPrompt);
      } else {
        throw new Error(`Penyedia LLM ${config.provider} tidak didukung.`);
      }

      return standardizeReceipt(rawJsonResult, trimmedText, config.name, config.defaultModel);
    } catch (err: any) {
      const errMsg = err?.message || "Kesalahan jaringan";
      failureErrors.push(`${config.name}: ${errMsg}`);
      // Proceed to the next provider fallback in loop
    }
  }

  // If all configured providers failed
  if (options?.allowLocalFallback) {
    const heuristic = parseReceiptHeuristic(trimmedText);
    heuristic.provider = `Fallback Lokal (${failureErrors.join(" | ")})`;
    return heuristic;
  }

  throw new Error(`Semua penyedia LLM gagal menganalisis struk: ${failureErrors.join("; ")}`);
}
