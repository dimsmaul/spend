import React from "react";
import { ChevronDown, ChevronUp, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { useI18n } from "@/i18n/useI18n";
import type { ScannedReceipt } from "../receipt";

interface ScanResultDetailsProps {
  result: ScannedReceipt;
  showRawOcr: boolean;
  onToggleRawOcr: () => void;
}

export const ScanResultDetails: React.FC<ScanResultDetailsProps> = ({ result, showRawOcr, onToggleRawOcr }) => {
  const { t, formatCurrency } = useI18n();

  return (
    <>
      {/* Detected Line Items Breakdown */}
      {result.items && result.items.length > 0 && (
        <div className="border-t pt-2.5 mt-2 space-y-1.5">
          <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {t("transactions.itemsDetail", { count: result.items.length })}
          </span>
          <div className="max-h-28 overflow-y-auto space-y-1 pr-1 text-xs text-muted-foreground">
            {result.items.map((it, idx) => (
              <div key={idx} className="flex justify-between items-center py-0.5 border-b border-border/50 last:border-0">
                <span className="truncate max-w-[220px]">{it.name}</span>
                <span className="font-medium shrink-0">{formatCurrency(it.price)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible Raw OCR Text Viewer */}
      {result.rawText && (
        <Collapsible open={showRawOcr} onOpenChange={onToggleRawOcr} className="border-t pt-2 mt-2">
          <CollapsibleTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                className="flex items-center justify-between w-full h-auto px-0 text-[11px] text-muted-foreground hover:text-foreground hover:bg-transparent transition-colors py-1"
              />
            }
          >
            <span className="flex items-center gap-1">
              <FileText className="h-3 w-3" />
              {showRawOcr ? t("transactions.hideRaw") : t("transactions.showRaw")}
            </span>
            {showRawOcr ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
          </CollapsibleTrigger>
          <CollapsibleContent>
            <pre className="mt-1.5 p-2 bg-muted rounded text-[10px] leading-relaxed font-mono whitespace-pre-wrap max-h-24 overflow-y-auto">
              {result.rawText}
            </pre>
          </CollapsibleContent>
        </Collapsible>
      )}
    </>
  );
};
