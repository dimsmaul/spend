import React from "react";
import { AlertCircle, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";

interface ScanErrorAlertProps {
  error: string;
  hasResult: boolean;
  onRetry: () => void;
  onLocalFallback: () => void;
}

export const ScanErrorAlert: React.FC<ScanErrorAlertProps> = ({ error, hasResult, onRetry, onLocalFallback }) => {
  const { t } = useI18n();

  return (
    <Alert variant="destructive" className="border-destructive/30 bg-destructive/10 p-3.5 text-xs">
      <AlertCircle />
      <AlertTitle className="font-semibold">{hasResult ? t("transactions.errReview") : t("transactions.errFailed")}</AlertTitle>
      <AlertDescription className="text-muted-foreground">
        <p>{error}</p>
        {!hasResult && (
          <div className="flex items-center gap-2 pt-2">
            <Button type="button" size="sm" variant="outline" onClick={onRetry} className="text-xs h-7 gap-1">
              <RefreshCw className="h-3 w-3" /> {t("common.retry")}
            </Button>
            <Button type="button" size="sm" variant="secondary" onClick={onLocalFallback} className="text-xs h-7 gap-1">
              {t("transactions.localExtract")}
            </Button>
          </div>
        )}
      </AlertDescription>
    </Alert>
  );
};
