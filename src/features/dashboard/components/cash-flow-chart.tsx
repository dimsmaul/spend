import React from "react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { useI18n } from "@/i18n";
import type { CashFlowSeries } from "../hooks/daily-cash-flow";

const SERIES = ["income", "expense"] as const;

/** The dashboard-01 area chart, fed with the filtered cash flow per day (or per month for long ranges). */
export const CashFlowChart: React.FC<{ series: CashFlowSeries; rangeLabel: string }> = ({ series, rangeLabel }) => {
  const { t, locale, formatCurrency } = useI18n();
  const monthly = series.bucket === "month";

  const config = {
    income: { label: t("common.income"), color: "var(--primary)" },
    expense: { label: t("common.expense"), color: "var(--muted-foreground)" },
  } satisfies ChartConfig;

  const shortDay = (value: unknown) =>
    new Date(`${value}${monthly ? "-01" : ""}T00:00:00`).toLocaleDateString(
      locale === "id" ? "id-ID" : "en-US",
      monthly ? { month: "short", year: "2-digit" } : { month: "short", day: "numeric" },
    );

  return (
    <Card className="@container/card">
      <CardHeader>
        <CardTitle>{t("dashboard.chartTitle")}</CardTitle>
        <CardDescription>{t(monthly ? "dashboard.chartMonthly" : "dashboard.chartDaily", { range: rangeLabel })}</CardDescription>
      </CardHeader>
      <CardContent className="px-2 sm:px-6">
        <ChartContainer config={config} className="aspect-auto h-[250px] w-full">
          <AreaChart data={series.points}>
            <defs>
              {SERIES.map((key) => (
                <linearGradient key={key} id={`fill-${key}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={`var(--color-${key})`} stopOpacity={0.8} />
                  <stop offset="95%" stopColor={`var(--color-${key})`} stopOpacity={0.1} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={32}
              tickFormatter={shortDay}
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  labelFormatter={shortDay}
                  indicator="dot"
                  formatter={(value, name) => (
                    <div className="flex w-full justify-between gap-4">
                      <span className="text-muted-foreground">{config[name as keyof typeof config]?.label}</span>
                      <span className="font-medium tabular-nums">{formatCurrency(Number(value))}</span>
                    </div>
                  )}
                />
              }
            />
            {SERIES.map((key) => (
              // monotone: a smoothed curve never dips below zero between two quiet days
              <Area key={key} dataKey={key} type="monotone" fill={`url(#fill-${key})`} stroke={`var(--color-${key})`} />
            ))}
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
};
