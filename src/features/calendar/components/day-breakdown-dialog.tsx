import React from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { ArrowDownLeft, ArrowUpRight, Receipt, Calendar } from "lucide-react";
import { useI18n } from "@/i18n";
import {
  formatLongDate,
  getCategoryColorTheme,
  type DayTransactionSummary,
} from "../hooks/calendar-utils";
import { cn } from "@/lib/utils";

export interface DayBreakdownDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  dateString: string | null;
  summary?: DayTransactionSummary;
  focusedTransactionId?: string | null;
}

export const DayBreakdownDialog: React.FC<DayBreakdownDialogProps> = ({
  open,
  onOpenChange,
  dateString,
  summary,
  focusedTransactionId,
}) => {
  const { t, formatCurrency: formatFullIDR } = useI18n();
  const formattedDate = dateString ? formatLongDate(dateString, t) : "";
  const transactions = summary?.transactions || [];
  const totalExpense = summary?.totalExpense || 0;
  const totalIncome = summary?.totalIncome || 0;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-[calc(100%-2rem)] sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-2 text-primary">
            <Calendar className="h-4 w-4" />
            <DialogTitle className="text-base font-semibold">
              {formattedDate || t("calendar.transactionDetails")}
            </DialogTitle>
          </div>
          <DialogDescription className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
            <span>
              {t("common.expense")}:{" "}
              <strong className="text-destructive font-semibold">
                {formatFullIDR(totalExpense)}
              </strong>
            </span>
            {totalIncome > 0 && (
              <span>
                {t("common.income")}:{" "}
                <strong className="text-emerald-600 font-semibold">
                  {formatFullIDR(totalIncome)}
                </strong>
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="mt-2 max-h-[60vh] overflow-y-auto space-y-3 pr-1">
          {transactions.length === 0 ? (
            <div className="py-8 text-center text-muted-foreground space-y-2">
              <Receipt className="mx-auto h-8 w-8 opacity-40" />
              <p className="text-sm font-medium">{t("calendar.noTransactionsOnDate")}</p>
              <p className="text-xs text-muted-foreground">
                {t("calendar.noTransactionsHint")}
              </p>
            </div>
          ) : (
            transactions.map((tx) => {
              const isIncome = tx.type === "INCOME";
              const sign = isIncome ? "+" : "-";
              const isFocused = focusedTransactionId && tx.id === focusedTransactionId;
              const colorTheme = getCategoryColorTheme(tx.category);

              return (
                <div
                  key={tx.id}
                  className={cn(
                    "flex items-center justify-between border-b pb-3 last:border-0 last:pb-0 gap-3 rounded p-1.5 transition-colors",
                    isFocused ? "bg-primary/10 border-primary/40 ring-1 ring-primary/30" : ""
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md border ${
                        isIncome
                          ? "bg-emerald-500/10 text-emerald-600 border-emerald-500/20"
                          : "bg-muted text-muted-foreground"
                      }`}
                    >
                      {isIncome ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">
                        {tx.description || tx.category}
                      </p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <Badge
                          variant="secondary"
                          className={cn("text-[10px] px-1.5 py-0 h-4 flex items-center gap-1")}
                        >
                          <span className={cn("size-1.5 rounded-full", colorTheme.dot)} />
                          <span>{tx.category}</span>
                        </Badge>
                        {tx.wallet_name && (
                          <span className="text-[11px] text-muted-foreground truncate">
                            • {tx.wallet_name}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <span
                      className={`text-sm font-semibold tabular-nums ${
                        isIncome ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                      }`}
                    >
                      {sign}
                      {formatFullIDR(tx.amount)}
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

