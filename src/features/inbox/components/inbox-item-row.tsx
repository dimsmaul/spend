import React from "react";
import { Check, Trash2, ArrowDownLeft, ArrowUpRight, Loader2, Image as ImageIcon, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useI18n } from "@/i18n";
import type { InboxItem } from "../types";
import { SourceBadge } from "./source-badge";

interface InboxItemRowProps {
  item: InboxItem;
  busy?: boolean;
  selected?: boolean;
  onSelect?: (id: string, on: boolean) => void;
  onApprove: (id: string) => void;
  onDiscard: (id: string) => void;
  /** Opens the draft to check its photo and change wallet or category before approving. */
  onReview?: (id: string) => void;
}

export const InboxItemRow: React.FC<InboxItemRowProps> = ({ item, busy = false, selected = false, onSelect, onApprove, onDiscard, onReview }) => {
  const { t, formatCurrency } = useI18n();
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b pb-3 last:border-0 last:pb-0 gap-3">
      <div className="flex items-center gap-3">
        {onSelect && (
          <Checkbox
            checked={selected}
            disabled={busy}
            onCheckedChange={(checked) => onSelect(item.id, checked === true)}
            aria-label={t("inbox.selectItem", { description: item.description })}
          />
        )}
        <div className="flex h-9 w-9 items-center justify-center rounded-md border bg-muted">
          {item.type === "INCOME" ? (
            <ArrowDownLeft className="h-4 w-4 text-foreground" />
          ) : (
            <ArrowUpRight className="h-4 w-4 text-muted-foreground" />
          )}
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h4 className="font-semibold text-sm">{item.description}</h4>
            {item.photo && <ImageIcon className="h-3.5 w-3.5 text-muted-foreground" aria-label={t("inbox.review.hasPhoto")} />}
            <SourceBadge source={item.source} />
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5">
            <span>{item.category}</span>
            <span>•</span>
            <span>{item.wallet_name || t("inbox.walletFallback")}</span>
            <span>•</span>
            <span>{item.date}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-4">
        <div className="text-right">
          <span className="text-sm font-bold block">
            {item.type === "INCOME" ? "+" : ""}{formatCurrency(item.amount)}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {onReview && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={t("inbox.review.open", { description: item.description })}
              onClick={() => onReview(item.id)}
              disabled={busy}
              className="text-xs text-muted-foreground"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
            </Button>
          )}
          <Button
            size="sm"
            variant="outline"
            onClick={() => onApprove(item.id)}
            disabled={busy}
            className="gap-1 text-xs"
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />} {t("inbox.approveItem")}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("inbox.discardAria")}
            onClick={() => onDiscard(item.id)}
            disabled={busy}
            className="text-xs text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
};
