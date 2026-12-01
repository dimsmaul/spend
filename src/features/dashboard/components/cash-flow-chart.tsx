import React, { useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useI18n } from "@/i18n";
import type { Transaction } from "@/types";
import { dailyCashFlow } from "../hooks/daily-cash-flow";

const RANGES = ["90", "30", "7"];
const SERIES = ["income", "expense"] as const;

/** The dashboard-01 area chart, fed with the real daily cash flow. */
export const CashFlowChart: React.FC<{ transactions: Transaction[] }> = ({ transactions }) => {
  const { t, locale, formatCurrency } = useI18n();
  const [range, setRange] = useState("30");
  const data = dailyCashFlow(transactions, Number(range));

  const config = {
    income: { label: t("common.income"), color: "var(--primary)" },
    expense: { label: t("common.expense"), color: "var(--muted-foreground)" },
  } satisfies ChartConfig;

  const shortDay = (value: unknown) =>
    new Date(`${value}T00:00:00`).toLocaleDateString(locale === "id" ? "id-ID" : "en-US", {
      month: "short",
      day: "numeric",
    });

  return (
    <Card className="@container/card">
      <CardHeader>
        <CardTitle>{t("dashboard.chartTitle")}</CardTitle>
        <CardDescription>{t("dashboard.chartDesc", { days: range })}</CardDescription>
        <CardAction>
          <ToggleGroup
            multiple={false}
            value={[range]}
            onValueChange={(value) => value[0] && setRange(String(value[0]))}
            variant="outline"
            spacing={0}
          >
            {RANGES.map((days) => (
              <ToggleGroupItem key={days} value={days} className="px-3">
                {t("dashboard.chartRange", { days })}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </CardAction>
      </CardHeader>
      <CardContent className="px-2 sm:px-6">
        <ChartContainer config={config} className="aspect-auto h-[250px] w-full">
          <AreaChart data={data}>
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
