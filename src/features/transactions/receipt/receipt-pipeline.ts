import type {
  ScannedReceipt,
  ReceiptPipelineOptions,
  ScanProgress,
} from "./types";
import { performOCR } from "./ocr-service";
import { hasConfiguredLLMProvider, parseReceiptWithLLM, parseReceiptHeuristic } from "./llm-parser";
import { parseReceiptWithServer, SERVER_PROVIDER } from "./server-parser";

/**
 * Two-stage receipt parsing pipeline:
 * Stage 1: Client-side OCR using Tesseract.js
 * Stage 2: LLM Extraction & Categorization with multi-provider fallback
 *
 * In "fast" mode (Mode Cepat):
 * Stage 2 is bypassed completely; fields are extracted instantly via local heuristics.
 */
export async function processReceipt(
  imageSource: string | File | Blob,
  options?: ReceiptPipelineOptions
): Promise<ScannedReceipt> {
  const isFastMode = options?.mode === "fast";
  const updateProgress = (progress: ScanProgress) => {
    if (options?.onProgress) {
      options.onProgress(progress);
    }
  };

  try {
    // Stage 1: OCR
    updateProgress({
      stage: "ocr",
      progress: 5,
      message: isFastMode
        ? "Tahap 1/1: Membaca teks struk (OCR lokal)..."
        : "Tahap 1/2: Menyiapkan OCR pemindai struk...",
    });

    const rawText = await performOCR(imageSource, {
      language: options?.language || "ind+eng",
      onProgress: (pct) => {
        // Map 0-100% of OCR
        const mapped = isFastMode
          ? Math.min(95, Math.round(10 + pct * 0.85))
          : Math.round(10 + pct * 0.4);
        updateProgress({
          stage: "ocr",
          progress: mapped,
          message: isFastMode
            ? `Tahap 1/1: Membaca teks struk (OCR)... (${pct}%)`
            : `Tahap 1/2: Membaca teks struk (OCR)... (${pct}%)`,
        });
      },
    });

    if (options?.onOcrComplete) {
      options.onOcrComplete(rawText);
    }

    // Mode Cepat: Bypass LLM and extract immediately via heuristics
    if (isFastMode) {
      updateProgress({
        stage: "ocr",
        progress: 98,
        message: "Mengekstrak data struk secara lokal...",
      });

      const parsedReceipt = parseReceiptHeuristic(rawText);
      parsedReceipt.provider = "Mode Cepat (OCR Saja)";

      updateProgress({
        stage: "success",
        progress: 100,
        message: "Berhasil mengekstrak data struk secara instan!",
      });

      return parsedReceipt;
    }

    // Stage 2: LLM Parsing & Auto-Categorization (Mode Cerdas)
    updateProgress({
      stage: "llm",
      progress: 60,
      message: "Tahap 2/2: Mengirim teks struk ke asisten AI...",
    });

    const onProviderAttempt = (providerName: string) => {
      updateProgress({
        stage: "llm",
        progress: 80,
        message: `Tahap 2/2: Menganalisis struk dengan ${providerName}...`,
      });
    };

    // A key in .env calls the provider from the browser; otherwise the server's saved key is used.
    const parsedReceipt = hasConfiguredLLMProvider()
      ? await parseReceiptWithLLM(rawText, {
        preferredProvider: options?.provider,
        allowLocalFallback: options?.allowLocalFallback,
        onProviderAttempt,
      })
      : await (async () => {
        onProviderAttempt(SERVER_PROVIDER);
        try {
          return await parseReceiptWithServer(rawText);
        } catch (error) {
          if (!options?.allowLocalFallback) throw error;
          const heuristic = parseReceiptHeuristic(rawText);
          heuristic.provider = `Fallback Lokal (${SERVER_PROVIDER})`;
          return heuristic;
        }
      })();

    updateProgress({
      stage: "success",
      progress: 100,
      message: "Berhasil mengekstrak data struk!",
    });

    return parsedReceipt;
  } catch (error: any) {
    const errorMsg = error?.message || "Terjadi kesalahan saat memproses struk.";
    updateProgress({
      stage: "error",
      progress: 0,
      message: errorMsg,
      error: errorMsg,
    });
    throw error;
  }
}

