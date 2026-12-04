import React from "react";
import { CalendarRange, Tags, Wallet as WalletIcon } from "lucide-react";
import { DatePicker } from "@/components/ui/date-picker";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { ChoiceFilter, FilterBar, MultiSelectFilter, SearchFilter, WalletFilter } from "@/components/filters";
import { useI18n } from "@/i18n";
import type { Wallet } from "@/types";
import { RANGE_PRESETS, TYPE_FILTERS, type TransactionFilters, type RangePreset, type TypeFilter } from "../hooks/transaction-filters";

interface TransactionFilterBarProps {
  filters: TransactionFilters;
  onChange: (patch: Partial<TransactionFilters>) => void;
  onClear: () => void;
  activeCount: number;
  /** Leave out on a page that is already one wallet's. */
  wallets?: Wallet[];
  categoryOptions: string[];
  /** Off where the page picks its own dates (the calendar). */
  showRange?: boolean;
}

const amountOrNull = (value: string) => (value === "" ? null : Math.max(0, Number(value)));

/** Filters for a list of transactions: dates, wallets, categories, type, text and amount. */
export const TransactionFilterBar: React.FC<TransactionFilterBarProps> = ({
  filters,
  onChange,
  onClear,
  activeCount,
  wallets,
  categoryOptions,
  showRange = true,
}) => {
  const { t } = useI18n();
  const typeLabel: Record<TypeFilter, string> = {
    ALL: t("common.all"),
    EXPENSE: t("common.expense"),
    INCOME: t("common.income"),
    TRANSFER: t("common.transfer"),
  };

  return (
    <div className="flex flex-col gap-2">
      <FilterBar active={activeCount} onClear={onClear}>
        {showRange && (
          <ChoiceFilter
            icon={<CalendarRange />}
            label={t("filters.range")}
            options={RANGE_PRESETS.map((preset) => ({ value: preset, label: t(`filters.${preset}`) }))}
            value={filters.range}
            onChange={(range) => onChange({ range: range as RangePreset })}
          />
        )}
        {wallets && (
          <WalletFilter
            icon={<WalletIcon />}
            wallets={wallets}
            selected={filters.wallets}
            onChange={(selected) => onChange({ wallets: selected })}
          />
        )}
        <MultiSelectFilter
          icon={<Tags />}
          label={t("filters.categories")}
          allLabel={t("filters.allCategories")}
          someLabel={(count) => t("filters.someCategories", { count })}
          options={categoryOptions.map((c) => ({ value: c, label: c }))}
          selected={filters.categories}
          onChange={(selected) => onChange({ categories: selected })}
        />
        <ToggleGroup
          aria-label={t("filters.type")}
          value={[filters.type]}
          onValueChange={(v) => v[0] && onChange({ type: v[0] as TypeFilter })}
          variant="outline"
          spacing={0}
        >
          {TYPE_FILTERS.map((type) => (
            <ToggleGroupItem key={type} value={type} size="sm" className="px-2.5 text-xs">
              {typeLabel[type]}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </FilterBar>

      <div className="flex flex-wrap items-center gap-2">
        {showRange && filters.range === "custom" && (
          <>
            <DatePicker
              aria-label={t("filters.from")}
              placeholder={t("filters.from")}
              value={filters.from}
              onChange={(from) => onChange({ from })}
              className="w-40"
            />
            <DatePicker
              aria-label={t("filters.to")}
              placeholder={t("filters.to")}
              value={filters.to}
              onChange={(to) => onChange({ to })}
              className="w-40"
            />
          </>
        )}
        <SearchFilter value={filters.q} onChange={(q) => onChange({ q })} placeholder={t("filters.search")} />
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label={t("filters.min")}
          placeholder={t("filters.min")}
          value={filters.min ?? ""}
          onChange={(e) => onChange({ min: amountOrNull(e.target.value) })}
          className="h-8 w-32"
        />
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label={t("filters.max")}
          placeholder={t("filters.max")}
          value={filters.max ?? ""}
          onChange={(e) => onChange({ max: amountOrNull(e.target.value) })}
          className="h-8 w-32"
        />
      </div>
    </div>
  );
};
