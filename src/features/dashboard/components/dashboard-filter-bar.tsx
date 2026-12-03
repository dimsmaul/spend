import React from "react";
import { CalendarRange, ChevronDown, Search, Tags, Wallet as WalletIcon, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { useI18n } from "@/i18n";
import type { Wallet } from "@/types";
import { RANGE_PRESETS, TYPE_FILTERS, type DashboardFilters, type RangePreset, type TypeFilter } from "../hooks/dashboard-filters";

interface DashboardFilterBarProps {
  filters: DashboardFilters;
  onChange: (patch: Partial<DashboardFilters>) => void;
  onClear: () => void;
  activeCount: number;
  wallets: Wallet[];
  categoryOptions: string[];
}

const toggle = (list: string[], value: string, on: boolean) =>
  on ? [...list, value] : list.filter((v) => v !== value);
const amountOrNull = (value: string) => (value === "" ? null : Math.max(0, Number(value)));

/** A dropdown of checkboxes; nothing ticked means everything. */
const MultiSelect: React.FC<{
  icon: React.ReactNode;
  label: string;
  options: { value: string; label: string }[];
  selected: string[];
  onChange: (selected: string[]) => void;
}> = ({ icon, label, options, selected, onChange }) => (
  <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
      {icon}
      <span className="max-w-40 truncate">{label}</span>
      <ChevronDown className="size-3.5 opacity-60" />
    </DropdownMenuTrigger>
    <DropdownMenuContent className="max-h-72 min-w-48 overflow-y-auto">
      {options.map((o) => (
        <DropdownMenuCheckboxItem
          key={o.value}
          checked={selected.includes(o.value)}
          onCheckedChange={(on) => onChange(toggle(selected, o.value, on))}
          closeOnClick={false}
        >
          {o.label}
        </DropdownMenuCheckboxItem>
      ))}
    </DropdownMenuContent>
  </DropdownMenu>
);

/** Filters for the whole dashboard: dates, wallets, categories, type, text and amount. */
export const DashboardFilterBar: React.FC<DashboardFilterBarProps> = ({
  filters,
  onChange,
  onClear,
  activeCount,
  wallets,
  categoryOptions,
}) => {
  const { t } = useI18n();
  const walletLabel = filters.wallets.length
    ? filters.wallets.length === 1
      ? (wallets.find((w) => w.id === filters.wallets[0])?.name ?? t("dashboard.filters.someWallets", { count: 1 }))
      : t("dashboard.filters.someWallets", { count: filters.wallets.length })
    : t("dashboard.filters.allWallets");
  const categoryLabel = filters.categories.length
    ? filters.categories.length === 1
      ? filters.categories[0]
      : t("dashboard.filters.someCategories", { count: filters.categories.length })
    : t("dashboard.filters.allCategories");
  const typeLabel: Record<TypeFilter, string> = {
    ALL: t("common.all"),
    EXPENSE: t("common.expense"),
    INCOME: t("common.income"),
    TRANSFER: t("dashboard.filters.transfer"),
  };

  return (
    <section aria-label={t("dashboard.filters.title")} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="sm" />}>
            <CalendarRange />
            {t(`dashboard.filters.${filters.range}`)}
            <ChevronDown className="size-3.5 opacity-60" />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-48">
            <DropdownMenuRadioGroup value={filters.range} onValueChange={(v) => onChange({ range: v as RangePreset })}>
              {RANGE_PRESETS.map((preset) => (
                <DropdownMenuRadioItem key={preset} value={preset}>
                  {t(`dashboard.filters.${preset}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>

        <MultiSelect
          icon={<WalletIcon />}
          label={walletLabel}
          options={wallets.map((w) => ({ value: w.id, label: w.name }))}
          selected={filters.wallets}
          onChange={(selected) => onChange({ wallets: selected })}
        />
        <MultiSelect
          icon={<Tags />}
          label={categoryLabel}
          options={categoryOptions.map((c) => ({ value: c, label: c }))}
          selected={filters.categories}
          onChange={(selected) => onChange({ categories: selected })}
        />

        <ToggleGroup
          aria-label={t("dashboard.filters.type")}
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

        {activeCount > 0 && (
          <Button variant="ghost" size="sm" onClick={onClear}>
            <X />
            {t("dashboard.filters.clear", { count: activeCount })}
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {filters.range === "custom" && (
          <>
            <DatePicker
              aria-label={t("dashboard.filters.from")}
              placeholder={t("dashboard.filters.from")}
              value={filters.from}
              onChange={(from) => onChange({ from })}
              className="w-40"
            />
            <DatePicker
              aria-label={t("dashboard.filters.to")}
              placeholder={t("dashboard.filters.to")}
              value={filters.to}
              onChange={(to) => onChange({ to })}
              className="w-40"
            />
          </>
        )}
        <div className="relative min-w-48 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label={t("common.search")}
            placeholder={t("dashboard.filters.search")}
            value={filters.q}
            onChange={(e) => onChange({ q: e.target.value })}
            className="h-8 pl-8"
          />
        </div>
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label={t("dashboard.filters.min")}
          placeholder={t("dashboard.filters.min")}
          value={filters.min ?? ""}
          onChange={(e) => onChange({ min: amountOrNull(e.target.value) })}
          className="h-8 w-32"
        />
        <Input
          type="number"
          inputMode="numeric"
          min={0}
          aria-label={t("dashboard.filters.max")}
          placeholder={t("dashboard.filters.max")}
          value={filters.max ?? ""}
          onChange={(e) => onChange({ max: amountOrNull(e.target.value) })}
          className="h-8 w-32"
        />
      </div>
    </section>
  );
};
