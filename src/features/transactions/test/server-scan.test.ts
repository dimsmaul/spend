// Smart scan without a browser key goes through the `receipt` Edge Function.
import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { supabase } from "@/lib/supabase";
import { setCustomOCRHandler } from "../receipt/ocr-service";
import { processReceipt } from "../receipt/receipt-pipeline";
import { redactLongDigits } from "../receipt/server-parser";

// The spies below go on the prototype: `supabase.functions` builds a new client on every read.
const OCR = "INDOMARET\n02-11-2026\nKARTU 4111 1111 1111 1111\nULTRA MILK 7.500\nTOTAL 27.500";

describe("smart scan through the server", () => {
  const originalEnv = { ...process.env };
  let invoke: ReturnType<typeof spyOn>;

  beforeEach(() => {
    delete process.env.VITE_GEMINI_API_KEY;
    delete process.env.VITE_OPENAI_API_KEY;
    delete process.env.VITE_OPENROUTER_API_KEY;
    setCustomOCRHandler(async () => OCR);
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    setCustomOCRHandler(null);
    invoke?.mockRestore();
  });

  it("sends only redacted text and fills the result from the server's answer", async () => {
    invoke = spyOn(Object.getPrototypeOf(supabase.functions), "invoke").mockResolvedValue({
      data: { receipt: { storeName: "INDOMARET", date: "2026-11-02", total: 27500, items: [{ name: "Ultra Milk", price: 7500 }], category: "Belanja" } },
      error: null,
    } as any);

    const result = await processReceipt("data:image/png;base64,x", { mode: "smart" });

    expect(invoke).toHaveBeenCalledTimes(1);
    const [name, options] = invoke.mock.calls[0] as [string, { body: { text: string } }];
    expect(name).toBe("receipt");
    expect(options.body.text).not.toContain("4111");
    expect(options.body.text).toContain("TOTAL 27.500");
    expect(result).toMatchObject({ storeName: "INDOMARET", date: "2026-11-02", total: 27500, provider: "AI Server" });
    expect(result.rawText).toBe(OCR);
  });

  it("throws the server's refusal as a translation key, or falls back to the local parser when allowed", async () => {
    const refusal = { error: { context: new Response(JSON.stringify({ error: "not_allowed" }), { status: 403 }) }, data: null };
    invoke = spyOn(Object.getPrototypeOf(supabase.functions), "invoke").mockImplementation(async () => ({
      ...refusal,
      error: { context: refusal.error.context.clone() },
    }) as any);

    await expect(processReceipt("data:image/png;base64,x", { mode: "smart" })).rejects.toThrow(
      "transactions.serverErrors.not_allowed",
    );
    const fallback = await processReceipt("data:image/png;base64,x", { mode: "smart", allowLocalFallback: true });
    expect(fallback.provider).toContain("Fallback Lokal");
    expect(fallback.total).toBe(27500);
  });

  it("treats an answer without a receipt as a failure", async () => {
    invoke = spyOn(Object.getPrototypeOf(supabase.functions), "invoke").mockResolvedValue({ data: [], error: null } as any);
    await expect(processReceipt("data:image/png;base64,x", { mode: "smart" })).rejects.toThrow(
      "transactions.serverErrors.failed",
    );
  });

  it("redacts long digit runs but keeps prices and dates", () => {
    expect(redactLongDigits("4111-1111-1111-1111 / 1234567890 / 27.500 / 2026-11-02 / 08123456789")).toBe(
      "[…] / […] / 27.500 / 2026-11-02 / […]",
    );
    // a date and time is not an account number, but a number right after a date still is
    expect(redactLongDigits("2026-11-02 10:30:00 | 02-11-2026 0123456789")).toBe("2026-11-02 10:30:00 | 02-11-2026 […]");
  });
});
