import React, { useState } from "react";
import { History } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import type { MonthlyScore } from "../query/scores";
import { ScoreDetails, scoreMonth, verdict } from "./score-details";

/** Every month's score; picking one shows why it got it. */
export const ScoreHistoryDialog: React.FC<{ scores: MonthlyScore[] }> = ({ scores }) => {
  const { t, locale } = useI18n();
  const [picked, setPicked] = useState<string | null>(null);

  return (
    <Dialog onOpenChange={(open) => !open && setPicked(null)}>
      <DialogTrigger render={<Button variant="outline" size="sm" />}>
        <History />
        {t("reports.scoreHistory")}
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("reports.scoreHistory")}</DialogTitle>
          <DialogDescription>{t("reports.scoreHistoryDesc")}</DialogDescription>
        </DialogHeader>
        <ul className="flex flex-col gap-2">
          {scores.map((score) => {
            const isOpen = picked === score.period;
            return (
              <li key={score.period} className="rounded-lg border">
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setPicked(isOpen ? null : score.period)}
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-lg p-3 text-left outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                    isOpen && "bg-muted",
                  )}
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{scoreMonth(score.period, locale)}</span>
                    <span className="text-xs text-muted-foreground">{t(`reports.${verdict(score.score)}`)}</span>
                  </span>
                  <span className="text-2xl font-bold tabular-nums">{score.score}</span>
                </button>
                {isOpen && (
                  <div className="p-3">
                    <ScoreDetails score={score} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </DialogContent>
    </Dialog>
  );
};
