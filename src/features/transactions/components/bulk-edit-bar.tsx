import React from "react";
import { ArrowLeftRight, CalendarDays, Sparkles, Tag, Trash2, Wallet } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useI18n } from "@/i18n/useI18n";
import type { BulkAction, BulkSelectState } from "../hooks/use-bulk-select";

const ACTIONS: { action: BulkAction; icon: React.ComponentType<{ className?: string }> }[] = [
  { action: "category", icon: Tag },
  { action: "wallet", icon: Wallet },
  { action: "date", icon: CalendarDays },
  { action: "rules", icon: Sparkles },
  { action: "transfer", icon: ArrowLeftRight },
  { action: "delete", icon: Trash2 },
];

/** Select-all for what the filters show, the count, and the bulk actions (like the Inbox selection bar). */
export const BulkEditBar: React.FC<{ state: BulkSelectState }> = ({ state }) => {
  const { t } = useI18n();
  const total = state.shownIds.length;
  const count = state.selectedIds.length;

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card px-3 py-2" data-testid="bulk-bar">
      <Checkbox
        checked={count > 0 && count === total}
        indeterminate={count > 0 && count < total}
        disabled={total === 0 || state.applying}
        onCheckedChange={(checked) => state.toggle(state.shownIds, checked === true)}
        aria-label={t("transactions.bulk.selectAll", { count: total })}
      />
      <span className="text-sm text-muted-foreground">
        {count ? t("transactions.bulk.selectedCount", { count }) : t("transactions.bulk.selectAll", { count: total })}
      </span>
      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {count > 0 &&
          ACTIONS.map(({ action, icon: Icon }) => (
            <Button
              key={action}
              size="sm"
              variant={action === "delete" ? "destructive" : "outline"}
              onClick={() => state.open(action)}
              disabled={state.applying}
              className="gap-1 text-xs"
            >
              <Icon className="h-3.5 w-3.5" /> {t(`transactions.bulk.actions.${action}`)}
            </Button>
          ))}
        {count > 0 && (
          <Button size="sm" variant="ghost" onClick={state.clear} disabled={state.applying} className="text-xs">
            {t("transactions.bulk.clear")}
          </Button>
        )}
        <Button size="sm" variant="secondary" onClick={state.stop} disabled={state.applying} className="text-xs">
          {t("transactions.bulk.done")}
        </Button>
      </div>
    </div>
  );
};
