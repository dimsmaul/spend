import React, { useRef, useState } from "react";
import { useI18n } from "@/i18n/useI18n";
import {
  processReceipt,
  getConfiguredProviders,
  parseReceiptHeuristic,
  type ScannedReceipt,
  type ScanProgress,
  type LLMProvider,
  type ScanMode,
} from "../receipt";

interface Options {
  setScanError: (message: string | null) => void;
  /** fills the review form from a scan result */
  onResult: (result: ScannedReceipt) => void;
}

const IDLE_PROGRESS: ScanProgress = { stage: "idle", progress: 0, message: "" };

/** OCR / LLM scan state machine: image, progress, result, retry. */
export function useScanPipeline({ setScanError, onResult }: Options) {
  const { t } = useI18n();

  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [scanProgress, setScanProgress] = useState<ScanProgress>(IDLE_PROGRESS);
  const [scannedResult, setScannedResult] = useState<ScannedReceipt | null>(null);
  const [lastRawOcrText, setLastRawOcrText] = useState<string | null>(null);

  // Mode selection: "fast" (OCR Saja) or "smart" (OCR + AI)
  const [scanMode, setScanMode] = useState<ScanMode>("smart");

  // LLM Provider configuration
  const configuredProviders = getConfiguredProviders();
  const [selectedProvider, setSelectedProvider] = useState<LLMProvider | undefined>(
    configuredProviders[0]?.provider || "gemini"
  );

  // Active scan ID ref to avoid stale async state mutations
  const activeScanIdRef = useRef(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const populateScanResult = (result: ScannedReceipt) => {
    setScannedResult(result);
    if (result.rawText) {
      setLastRawOcrText(result.rawText);
    }
    onResult(result);
  };

  const startReceiptScan = async (imageSource: string) => {
    const scanId = ++activeScanIdRef.current;
    setIsScanning(true);
    setScanError(null);
    setScannedResult(null);

    try {
      const result = await processReceipt(imageSource, {
        mode: scanMode,
        provider: selectedProvider,
        allowLocalFallback: false, // Let errors bubble up to display clear user-facing feedback
        onProgress: (p) => {
          if (activeScanIdRef.current === scanId) {
            setScanProgress(p);
          }
        },
        onOcrComplete: (raw) => {
          if (activeScanIdRef.current === scanId) {
            setLastRawOcrText(raw);
          }
        },
      });

      if (activeScanIdRef.current !== scanId) return;
      populateScanResult(result);
    } catch (err: any) {
      if (activeScanIdRef.current !== scanId) return;
      // The server path throws translation keys; the rest throw ready text.
      const message: string | undefined = err?.message?.startsWith("transactions.serverErrors.")
        ? t(err.message)
        : err?.message;
      setScanError(message || t("transactions.scanFailed"));
      setScanProgress({
        stage: "error",
        progress: 0,
        message: t("transactions.scanFailedProgress"),
        error: message,
      });
    } finally {
      if (activeScanIdRef.current === scanId) {
        setIsScanning(false);
      }
    }
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size === 0) {
      setScanError(t("transactions.emptyImage"));
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      setSelectedImage(dataUrl);
      startReceiptScan(dataUrl);
    };
    reader.onerror = () => {
      setScanError(t("transactions.readFail"));
    };
    reader.readAsDataURL(file);
  };

  const handleRetryWithLocalFallback = () => {
    const rawToUse = lastRawOcrText || scannedResult?.rawText;
    if (rawToUse) {
      // Instant fallback: OCR already ran, parse directly with heuristics!
      const fallbackResult = parseReceiptHeuristic(rawToUse);
      fallbackResult.provider = t("transactions.offlineProvider");
      populateScanResult(fallbackResult);
      setScanError(null);
      setScanProgress({
        stage: "success",
        progress: 100,
        message: t("transactions.offlineSuccess"),
      });
      return;
    }

    if (selectedImage) {
      // Re-run with allowLocalFallback = true
      const scanId = ++activeScanIdRef.current;
      setIsScanning(true);
      setScanError(null);
      processReceipt(selectedImage, {
        provider: selectedProvider,
        allowLocalFallback: true,
        onProgress: (p) => {
          if (activeScanIdRef.current === scanId) setScanProgress(p);
        },
        onOcrComplete: (raw) => {
          if (activeScanIdRef.current === scanId) setLastRawOcrText(raw);
        },
      })
        .then((res) => {
          if (activeScanIdRef.current === scanId) {
            populateScanResult(res);
          }
        })
        .catch((err) => {
          if (activeScanIdRef.current === scanId) {
            const msg = err?.message || t("transactions.offlineFailed");
            setScanError(msg);
            setScanProgress({
              stage: "error",
              progress: 0,
              message: t("transactions.scanFailedProgress"),
              error: msg,
            });
          }
        })
        .finally(() => {
          if (activeScanIdRef.current === scanId) {
            setIsScanning(false);
          }
        });
    }
  };

  const retryScan = () => {
    if (selectedImage) {
      startReceiptScan(selectedImage);
    } else {
      fileInputRef.current?.click();
    }
  };

  const resetPipeline = () => {
    activeScanIdRef.current++;
    setSelectedImage(null);
    setIsScanning(false);
    setScanError(null);
    setScannedResult(null);
    setLastRawOcrText(null);
    setScanProgress(IDLE_PROGRESS);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  return {
    selectedImage,
    isScanning,
    scanProgress,
    scannedResult,
    scanMode,
    setScanMode,
    selectedProvider,
    setSelectedProvider,
    configuredProviders,
    fileInputRef,
    handleImageChange,
    handleRetryWithLocalFallback,
    retryScan,
    resetPipeline,
  };
}
