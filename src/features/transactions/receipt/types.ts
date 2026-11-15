export interface ScannedReceiptItem {
  name: string;
  price: number;
}

export interface ScannedReceipt {
  storeName: string;
  date: string; // YYYY-MM-DD
  total: number;
  items: ScannedReceiptItem[];
  category: string;
  rawText?: string;
  provider?: string;
  model?: string;
}

export type LLMProvider = "gemini" | "openai" | "openrouter";

export interface ProviderConfig {
  provider: LLMProvider;
  apiKey: string;
  name: string;
  defaultModel: string;
}

export type ScanStage = "idle" | "ocr" | "llm" | "success" | "error";

export interface ScanProgress {
  stage: ScanStage;
  progress: number; // 0 - 100
  message: string;
  error?: string;
}

export type ScanMode = "fast" | "smart";

export interface ReceiptPipelineOptions {
  provider?: LLMProvider;
  language?: string;
  onProgress?: (progress: ScanProgress) => void;
  onOcrComplete?: (rawText: string) => void;
  allowLocalFallback?: boolean;
  mode?: ScanMode;
}

