import React from "react";
import { Check, Loader2, Sparkles, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";
import type { useScanReceipt } from "../hooks/use-scan-receipt";
import { ScanModeTabs } from "./scan-mode-tabs";
import { ScanErrorAlert } from "./scan-error-alert";
import { ScanDropzone } from "./scan-dropzone";
import { ScanPreview } from "./scan-preview";
import { ScanReviewForm } from "./scan-review-form";

interface ScanReceiptDialogProps {
  state: ReturnType<typeof useScanReceipt>;
  wallets: Wallet[];
}

export const ScanReceiptDialog: React.FC<ScanReceiptDialogProps> = ({ state, wallets }) => {
  const { t } = useI18n();
  const { pipeline, review } = state;
  const { selectedImage, isScanning, scannedResult } = pipeline;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <div className="flex items-center justify-between">
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              {t("transactions.scanTitle")}
            </DialogTitle>
          </div>
        </DialogHeader>

        <ScanModeTabs
          mode={pipeline.scanMode}
          onModeChange={pipeline.setScanMode}
          isScanning={isScanning}
          providers={pipeline.configuredProviders}
          selectedProvider={pipeline.selectedProvider}
          onProviderChange={pipeline.setSelectedProvider}
        />

        <Input
          type="file"
          accept="image/*"
          capture="environment"
          ref={pipeline.fileInputRef}
          onChange={pipeline.handleImageChange}
          className="hidden"
        />

        {/* Error Feedback State */}
        {state.scanError && !isScanning && (
          <ScanErrorAlert
            error={state.scanError}
            hasResult={Boolean(scannedResult)}
            onRetry={pipeline.retryScan}
            onLocalFallback={pipeline.handleRetryWithLocalFallback}
          />
        )}

        {!selectedImage ? (
          <ScanDropzone
            mode={pipeline.scanMode}
            providers={pipeline.configuredProviders}
            onPick={() => pipeline.fileInputRef.current?.click()}
          />
        ) : (
          <div className="space-y-4">
            <ScanPreview
              image={selectedImage}
              isScanning={isScanning}
              mode={pipeline.scanMode}
              progress={pipeline.scanProgress}
            />
            {/* Scanned Result Review & Edit Form */}
            {scannedResult && !isScanning && (
              <ScanReviewForm state={review} result={scannedResult} wallets={wallets} />
            )}
          </div>
        )}

        <DialogFooter className="gap-2 sm:gap-0">
          {selectedImage && (
            <Button
              type="button"
              variant="ghost"
              onClick={state.reset}
              disabled={isScanning}
              className="gap-1.5"
            >
              <Trash2 className="h-4 w-4" /> {t("transactions.redo")}
            </Button>
          )}
          <Button
            type="submit"
            form="scan-review-form"
            data-testid="save-scanned-receipt-btn"
            disabled={!scannedResult || !review.canSave || isScanning || review.isPending || review.form.formState.isSubmitting}
            className="gap-1.5"
          >
            {review.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
            {t("transactions.saveTx")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
