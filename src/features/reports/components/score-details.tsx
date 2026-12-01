import React from "react";
import { Check, TrendingUp } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n";
import type { MonthlyScore } from "../query/scores";

export const verdict = (score: number) =>
  score >= 80 ? "veryHealthy" : score >= 60 ? "healthy" : score >= 40 ? "needsWork" : "critical";

export const scoreMonth = (period: string, locale: string) =>
  new Date(`${period}-01T00:00:00`).toLocaleDateString(locale === "id" ? "id-ID" : "en-US", {
    month: "long",
    year: "numeric",
  });

/** Why a month got its score. */
export const ScoreDetails: React.FC<{ score: MonthlyScore }> = ({ score }) => {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-4 text-sm">
      <Progress value={score.score} />
      <p className="leading-relaxed">{score.summary}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {[
          { title: "reports.strengths", items: score.strengths, Icon: Check },
          { title: "reports.improvements", items: score.improvements, Icon: TrendingUp },
        ].map(
          ({ title, items, Icon }) =>
            items.length > 0 && (
              <div key={title} className="flex flex-col gap-2">
                <p className="font-medium">{t(title)}</p>
                <ul className="flex flex-col gap-1.5 text-muted-foreground">
                  {items.map((item) => (
                    <li key={item} className="flex gap-2">
                      <Icon className="mt-0.5 size-4 shrink-0" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ),
        )}
      </div>
    </div>
  );
};
