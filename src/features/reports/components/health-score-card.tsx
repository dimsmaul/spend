import React from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { useI18n } from "@/i18n";
import type { useMonthlyScore } from "../hooks/use-monthly-score";
import { ScoreDetails, scoreMonth, verdict } from "./score-details";
import { ScoreHistoryDialog } from "./score-history-dialog";

/** The AI's rating of the newest released budget month. */
export const HealthScoreCard: React.FC<{ state: ReturnType<typeof useMonthlyScore> }> = ({ state }) => {
  const { t, locale } = useI18n();
  // While the newest month is still being rated, the one before it stays on show.
  const shown = state.scores.find((score) => score.period === state.due) ?? state.scores[0];
  const releaseDay = new Date(`${state.nextRelease}T00:00:00`).toLocaleDateString(
    locale === "id" ? "id-ID" : "en-US",
    { day: "numeric", month: "long" },
  );

  return (
    <Card>
      <CardHeader>
        <CardDescription>
          {t("reports.healthScore")}
          {shown ? ` · ${scoreMonth(shown.period, locale)}` : ""}
        </CardDescription>
        {shown && (
          <div className="flex flex-wrap items-center gap-3">
            <CardTitle className="text-4xl font-bold tabular-nums">
              {shown.score}
              <span className="ml-1 text-sm font-normal text-muted-foreground">/ 100</span>
            </CardTitle>
            <Badge variant="outline">{t(`reports.${verdict(shown.score)}`)}</Badge>
          </div>
        )}
        {state.scores.length > 0 && (
          <CardAction>
            <ScoreHistoryDialog scores={state.scores} />
          </CardAction>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-4 text-sm">
        {shown && <ScoreDetails score={shown} />}

        {state.isLoading && <Progress value={null} />}
        {state.rating && (
          <p role="status" className="flex items-center gap-2 text-muted-foreground">
            <Loader2 className="size-4 animate-spin" />
            {t("reports.rating", { month: scoreMonth(state.rating, locale) })}
          </p>
        )}
        {state.error && !state.isRating && (
          <div className="flex flex-wrap items-center gap-3">
            <p role="alert" className="text-destructive">
              {t(state.error)}
            </p>
            <Button variant="outline" size="sm" onClick={state.retry}>
              {t("common.retry")}
            </Button>
          </div>
        )}
        {!shown && !state.isLoading && !state.isRating && !state.error && (
          <p className="text-muted-foreground">{t("reports.noScore")}</p>
        )}

        <p className="text-xs text-muted-foreground">{t("reports.nextRelease", { date: releaseDay })}</p>
      </CardContent>
    </Card>
  );
};
