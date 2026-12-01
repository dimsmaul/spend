import React from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { useI18n } from "@/i18n";
import type { MonthFlow, Slice } from "../hooks/report-series";

/** The app's primary colour leads every chart. */
const PRIMARY = { light: "var(--primary)", dark: "var(--primary)" };
/** Second series next to the primary one, as on the dashboard chart. */
const SECOND = { light: "var(--muted-foreground)", dark: "var(--muted-foreground)" };
/**
 * Category colours, primary first. Neighbours are checked for colour-blind separation on both cards.
 * The lime itself is faint on white, so category charts always carry a legend and amounts.
 */
const CATEGORY = [
  PRIMARY,
  { light: "#257de0", dark: "#338ced" },
  { light: "#f47230", dark: "#e76624" },
  { light: "#6a4ce2", dark: "#9887ef" },
  { light: "#ee7fac", dark: "#e24d8b" },
];
const NEGATIVE = { light: "#ec4647", dark: "#eb6263" };
const OTHER = { light: "#a3a3a3", dark: "#737373" };
const HEIGHT = "aspect-auto h-[260px] w-full";

function useChartText() {
  const { t, locale, formatCurrency } = useI18n();
  const tag = locale === "id" ? "id-ID" : "en-US";
  return {
    t,
    month: (period: unknown) =>
      new Date(`${period}-01T00:00:00`).toLocaleDateString(tag, { month: "short", year: "2-digit" }),
    compact: (value: number) =>
      new Intl.NumberFormat(tag, { notation: "compact", maximumFractionDigits: 1 }).format(value),
    money: formatCurrency,
  };
}

/** A tooltip row with the series colour, its name and the full amount. */
const moneyRow = (config: ChartConfig, money: (value: number) => string) =>
  function Row(value: unknown, name: unknown, item: { color?: string; payload?: { fill?: string } }) {
    return (
      <div className="flex w-full items-center gap-2">
        <span className="size-2 shrink-0 rounded-[2px]" style={{ background: item.payload?.fill ?? item.color }} />
        <span className="text-muted-foreground">{config[String(name)]?.label ?? String(name)}</span>
        <span className="ml-auto pl-3 font-medium tabular-nums">{money(Number(value))}</span>
      </div>
    );
  };

const ChartCard: React.FC<{ title: string; description: string; empty: boolean; children: React.ReactNode }> = ({
  title,
  description,
  empty,
  children,
}) => {
  const { t } = useI18n();
  return (
    <Card className="min-w-0">
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {empty ? (
          <p className="flex h-[260px] items-center justify-center text-sm text-muted-foreground">
            {t("common.noData")}
          </p>
        ) : (
          children
        )}
      </CardContent>
    </Card>
  );
};

export const IncomeExpenseChart: React.FC<{ data: MonthFlow[] }> = ({ data }) => {
  const { t, month, compact, money } = useChartText();
  const config = {
    income: { label: t("common.income"), theme: PRIMARY },
    expense: { label: t("common.expense"), theme: SECOND },
  } satisfies ChartConfig;

  return (
    <ChartCard
      title={t("reports.flowTitle")}
      description={t("reports.sixMonths")}
      empty={data.every((row) => !row.income && !row.expense)}
    >
      <ChartContainer config={config} className={HEIGHT}>
        <BarChart data={data} barGap={2}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="period" tickLine={false} axisLine={false} tickFormatter={month} />
          <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={compact} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={month} formatter={moneyRow(config, money)} />} />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="income" fill="var(--color-income)" radius={[4, 4, 0, 0]} />
          <Bar dataKey="expense" fill="var(--color-expense)" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ChartContainer>
    </ChartCard>
  );
};

export const NetSavingsChart: React.FC<{ data: MonthFlow[] }> = ({ data }) => {
  const { t, month, compact, money } = useChartText();
  const config = {
    net: { label: t("reports.netSavings"), theme: PRIMARY },
    deficit: { label: t("reports.deficit"), theme: NEGATIVE },
  } satisfies ChartConfig;

  return (
    <ChartCard title={t("reports.netTitle")} description={t("reports.netDesc")} empty={data.every((row) => !row.net)}>
      <ChartContainer config={config} className={HEIGHT}>
        <BarChart data={data}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="period" tickLine={false} axisLine={false} tickFormatter={month} />
          <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={compact} />
          <ReferenceLine y={0} stroke="var(--border)" />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={month} formatter={moneyRow(config, money)} />} />
          <Bar dataKey="net" radius={4}>
            {data.map((row) => (
              <Cell key={row.period} fill={row.net < 0 ? "var(--color-deficit)" : "var(--color-net)"} />
            ))}
          </Bar>
        </BarChart>
      </ChartContainer>
    </ChartCard>
  );
};

export const CategoryDonutChart: React.FC<{ slices: Slice[] }> = ({ slices }) => {
  const { t, money } = useChartText();
  const config: ChartConfig = Object.fromEntries(
    slices.map((slice, i) => [`s${i}`, { label: slice.name, theme: CATEGORY[i] ?? OTHER }]),
  );
  const data = slices.map((slice, i) => ({ key: `s${i}`, amount: slice.amount, fill: `var(--color-s${i})` }));

  return (
    <ChartCard title={t("reports.shareTitle")} description={t("reports.thisMonth")} empty={slices.length === 0}>
      <ChartContainer config={config} className={HEIGHT}>
        <PieChart>
          <ChartTooltip content={<ChartTooltipContent hideLabel nameKey="key" formatter={moneyRow(config, money)} />} />
          <Pie data={data} dataKey="amount" nameKey="key" innerRadius={60} outerRadius={95} paddingAngle={2} />
          <ChartLegend content={<ChartLegendContent nameKey="key" />} className="flex-wrap" />
        </PieChart>
      </ChartContainer>
    </ChartCard>
  );
};

interface TrendProps {
  names: string[];
  rows: Record<string, number | string>[];
  hasOther: boolean;
}

export const CategoryTrendChart: React.FC<TrendProps> = ({ names, rows, hasOther }) => {
  const { t, month, compact, money } = useChartText();
  const keys = [...names.map((_, i) => `c${i}`), ...(hasOther ? ["other"] : [])];
  const config: ChartConfig = Object.fromEntries(
    keys.map((key, i) => [key, { label: names[i] ?? t("reports.other"), theme: key === "other" ? OTHER : CATEGORY[i] }]),
  );

  return (
    <ChartCard title={t("reports.trendTitle")} description={t("reports.sixMonths")} empty={names.length === 0}>
      <ChartContainer config={config} className={HEIGHT}>
        <BarChart data={rows}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="period" tickLine={false} axisLine={false} tickFormatter={month} />
          <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={compact} />
          <ChartTooltip content={<ChartTooltipContent labelFormatter={month} formatter={moneyRow(config, money)} />} />
          <ChartLegend content={<ChartLegendContent />} className="flex-wrap" />
          {keys.map((key) => (
            // the card-coloured outline keeps a gap between stacked pieces
            <Bar key={key} dataKey={key} stackId="expense" fill={`var(--color-${key})`} stroke="var(--card)" strokeWidth={1} />
          ))}
        </BarChart>
      </ChartContainer>
    </ChartCard>
  );
};

export const SpendingPaceChart: React.FC<{ data: { day: number; current?: number; previous?: number }[] }> = ({
  data,
}) => {
  const { t, compact, money } = useChartText();
  const config = {
    current: { label: t("reports.thisMonth"), theme: PRIMARY },
    previous: { label: t("reports.lastMonth"), theme: OTHER },
  } satisfies ChartConfig;

  return (
    <ChartCard
      title={t("reports.paceTitle")}
      description={t("reports.paceDesc")}
      empty={data.every((row) => !row.current && !row.previous)}
    >
      <ChartContainer config={config} className={HEIGHT}>
        <LineChart data={data}>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="day" tickLine={false} axisLine={false} minTickGap={24} />
          <YAxis tickLine={false} axisLine={false} width={48} tickFormatter={compact} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_, items) => t("reports.dayNumber", { day: String(items?.[0]?.payload?.day ?? "") })}
                formatter={moneyRow(config, money)}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Line dataKey="previous" type="monotone" stroke="var(--color-previous)" strokeWidth={2} strokeDasharray="4 4" dot={false} />
          <Line dataKey="current" type="monotone" stroke="var(--color-current)" strokeWidth={2} dot={false} />
        </LineChart>
      </ChartContainer>
    </ChartCard>
  );
};

/** Names down the side, one bar (or one pair of bars) each. */
const SideBars: React.FC<{
  data: Record<string, string | number>[];
  config: ChartConfig;
  keys: string[];
}> = ({ data, config, keys }) => {
  const { compact, money } = useChartText();
  return (
    <ChartContainer
      config={config}
      className="aspect-auto w-full"
      style={{ height: Math.max(260, data.length * (keys.length * 18 + 20) + 40) }}
    >
      <BarChart data={data} layout="vertical" barGap={2}>
        <CartesianGrid horizontal={false} />
        <XAxis type="number" tickLine={false} axisLine={false} tickFormatter={compact} />
        <YAxis type="category" dataKey="name" tickLine={false} axisLine={false} width={96} />
        <ChartTooltip content={<ChartTooltipContent formatter={moneyRow(config, money)} />} />
        {keys.length > 1 && <ChartLegend content={<ChartLegendContent />} />}
        {keys.map((key) => (
          <Bar key={key} dataKey={key} fill={`var(--color-${key})`} radius={[0, 4, 4, 0]} />
        ))}
      </BarChart>
    </ChartContainer>
  );
};

export const WalletSpendingChart: React.FC<{ slices: Slice[] }> = ({ slices }) => {
  const { t } = useI18n();
  return (
    <ChartCard title={t("reports.walletTitle")} description={t("reports.thisMonth")} empty={slices.length === 0}>
      <SideBars
        data={slices.map((slice) => ({ name: slice.name, amount: slice.amount }))}
        config={{ amount: { label: t("common.expense"), theme: PRIMARY } }}
        keys={["amount"]}
      />
    </ChartCard>
  );
};

export const BudgetUsageChart: React.FC<{ data: { name: string; limit: number; spent: number }[] }> = ({ data }) => {
  const { t } = useI18n();
  return (
    <ChartCard title={t("reports.budgetTitle")} description={t("reports.thisMonth")} empty={data.length === 0}>
      <SideBars
        data={data}
        config={{
          limit: { label: t("reports.budgetLimit"), theme: OTHER },
          spent: { label: t("reports.budgetSpent"), theme: PRIMARY },
        }}
        keys={["limit", "spent"]}
      />
    </ChartCard>
  );
};
