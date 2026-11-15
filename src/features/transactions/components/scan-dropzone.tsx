import React from "react";
import { AlertCircle, Camera, Zap } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n/useI18n";
import type { ProviderConfig, ScanMode } from "../receipt";

interface ScanDropzoneProps {
  mode: ScanMode;
  providers: ProviderConfig[];
  onPick: () => void;
}

export const ScanDropzone: React.FC<ScanDropzoneProps> = ({ mode, providers, onPick }) => {
  const { t } = useI18n();

  return (
    <div
      onClick={onPick}
      className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer hover:bg-muted/50 transition-colors space-y-3"
    >
      <div className="flex h-14 w-14 mx-auto items-center justify-center rounded-full bg-primary/10 text-primary">
        <Camera className="h-7 w-7" />
      </div>
      <div className="space-y-1">
        <p className="text-sm font-semibold">{t("transactions.scanPrompt")}</p>
        <p className="text-xs text-muted-foreground max-w-xs mx-auto">{t("transactions.scanSupport")}</p>
      </div>

      {mode === "smart" ? (
        providers.length === 0 ? (
          <Alert className="mt-2 text-[11px] text-amber-600 bg-amber-500/10 p-2 border-amber-500/20">
            <AlertCircle />
            <AlertDescription className="text-amber-600">{t("transactions.apiKeyMissing")}</AlertDescription>
          </Alert>
        ) : (
          <div className="text-[11px] text-muted-foreground flex items-center justify-center gap-1.5">
            <Badge variant="outline" className="text-[10px]">
              OCR Tesseract.js
            </Badge>
            <span>+</span>
            <Badge variant="outline" className="text-[10px]">
              {providers[0]?.name}
            </Badge>
          </div>
        )
      ) : (
        <div className="text-[11px] text-muted-foreground flex items-center justify-center gap-1.5">
          <Badge variant="secondary" className="text-[10px] bg-secondary/80">
            <Zap className="h-3 w-3 mr-1 text-primary" />
            {t("transactions.ocrInstant")}
          </Badge>
        </div>
      )}
    </div>
  );
};
