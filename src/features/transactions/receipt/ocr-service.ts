import Tesseract from "tesseract.js";

export interface OCROptions {
  language?: string;
  onProgress?: (progress: number, status: string) => void;
}

// For unit testing environments where Web Workers / WASM cannot spin up
type OCRHandler = (imageSource: string | File | Blob, options?: OCROptions) => Promise<string>;
let customOCRHandler: OCRHandler | null = null;

export function setCustomOCRHandler(handler: OCRHandler | null): void {
  customOCRHandler = handler;
}

/**
 * Extracts raw text from an image (data URL, File, Blob, or URL) using client-side OCR.
 */
export async function performOCR(
  imageSource: string | File | Blob,
  options?: OCROptions
): Promise<string> {
  if (
    !imageSource ||
    (typeof imageSource === "string" && !imageSource.trim()) ||
    (typeof Blob !== "undefined" && imageSource instanceof Blob && imageSource.size === 0)
  ) {
    throw new Error("Gambar struk tidak valid atau tidak ditemukan.");
  }

  let rawText = "";
  if (customOCRHandler) {
    rawText = (await customOCRHandler(imageSource, options)) || "";
  } else {
    const language = options?.language || "ind+eng";

    try {
      const result = await Tesseract.recognize(
        imageSource as any,
        language,
        {
          logger: (m) => {
            if (m && typeof m.progress === "number" && options?.onProgress) {
              const pct = Math.min(100, Math.max(0, Math.round(m.progress * 100)));
              options.onProgress(pct, m.status || "processing");
            }
          },
        }
      );
      rawText = result?.data?.text || "";
    } catch (err: any) {
      const errMsg = err?.message || "";
      // If ind+eng fails (e.g. Indonesian language data fails to download), fallback to 'eng'
      if (
        language !== "eng" &&
        (errMsg.includes("language") || errMsg.includes("traineddata") || errMsg.includes("ind"))
      ) {
        return performOCR(imageSource, { ...options, language: "eng" });
      }

      if (errMsg.includes("Teks struk tidak terdeteksi")) {
        throw err;
      }

      throw new Error(`Gagal membaca teks struk (OCR): ${errMsg || "Kesalahan tidak diketahui"}`);
    }
  }

  const trimmed = rawText.trim();
  if (!trimmed) {
    throw new Error("Teks struk tidak terdeteksi. Pastikan gambar jelas, tegak, dan pencahayaan cukup.");
  }

  return trimmed;
}
