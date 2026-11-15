import React from "react";
import { Loader2 } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n/useI18n";
import type { ScanMode, ScanProgress } from "../receipt";

interface ScanPreviewProps {
  image: string;
  isScanning: boolean;
  mode: ScanMode;
  progress: ScanProgress;
}

export const ScanPreview: React.FC<ScanPreviewProps> = ({ image, isScanning, mode, progress }) => {
  const { t } = useI18n();

  return (
    <div className="relative rounded-md overflow-hidden max-h-48 border flex items-center justify-center bg-muted">
      <img src={image} alt={t("transactions.receiptAlt")} className="object-contain max-h-48 w-full" />

      {/* Loading State: Distinct OCR and LLM Stages */}
      {isScanning && (
        <div className="absolute inset-0 bg-background/90 backdrop-blur-xs flex flex-col items-center justify-center p-4 text-center space-y-3">
          <Loader2 className="h-7 w-7 animate-spin text-primary" />
          <div className="space-y-1 w-full max-w-xs">
            <p className="text-xs font-semibold tracking-wide uppercase text-primary">
              {mode === "fast"
                ? t("transactions.stageFast")
                : progress.stage === "ocr"
                  ? t("transactions.stage1")
                  : t("transactions.stage2")}
            </p>
            <p className="text-xs text-muted-foreground">{progress.message || t("transactions.processing")}</p>
            {/* Visual Progress Bar */}
            <Progress value={Math.max(5, progress.progress)} className="mt-2" />
          </div>
        </div>
      )}
    </div>
  );
};
