import React from "react";
import { ChevronDown, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";

export interface FilterOption {
  value: string;
  label: string;
}

/** The row the filter controls sit in, with a "Clear (n)" button once any filter is on. */
export const FilterBar: React.FC<{ active: number; onClear: () => void; children: React.ReactNode; className?: string }> = ({
  active,
  onClear,
  children,
  className,
}) => {
  const { t } = useI18n();
  return (
    <section aria-label={t("filters.title")} className={cn("flex flex-wrap items-center gap-2", className)}>
      {children}
      {active > 0 && (
        <Button variant="ghost" size="sm" onClick={onClear}>
          <X />
          {t("filters.clear", { count: active })}
        </Button>
      )}
    </section>
  );
};

export const SearchFilter: React.FC<{ value: string; onChange: (value: string) => void; placeholder: string }> = ({
  value,
  onChange,
  placeholder,
}) => {
  const { t } = useI18n();
  return (
    <div className="relative min-w-48 flex-1">
      <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search"
        aria-label={t("common.search")}
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="h-8 pl-8"
      />
    </div>
  );
};

const Trigger: React.FC<{ icon?: React.ReactNode; label: string; title: string }> = ({ icon, label, title }) => (
  <DropdownMenuTrigger render={<Button variant="outline" size="sm" title={title} />}>
    {icon}
    <span className="max-w-40 truncate">{label}</span>
    <ChevronDown className="size-3.5 opacity-60" />
  </DropdownMenuTrigger>
);

/** Pick one option from a dropdown (the first option is usually "All"). */
export const ChoiceFilter: React.FC<{
  icon?: React.ReactNode;
  label: string;
  options: FilterOption[];
  value: string;
  onChange: (value: string) => void;
}> = ({ icon, label, options, value, onChange }) => (
  <DropdownMenu>
    <Trigger icon={icon} title={label} label={options.find((o) => o.value === value)?.label ?? options[0]?.label ?? label} />
    <DropdownMenuContent className="max-h-72 min-w-48 overflow-y-auto">
      <DropdownMenuRadioGroup value={value} onValueChange={(v) => onChange(String(v))}>
        {options.map((o) => (
          <DropdownMenuRadioItem key={o.value} value={o.value}>
            {o.label}
          </DropdownMenuRadioItem>
        ))}
      </DropdownMenuRadioGroup>
    </DropdownMenuContent>
  </DropdownMenu>
);

/** A dropdown of checkboxes; nothing ticked means everything. */
export const MultiSelectFilter: React.FC<{
  icon?: React.ReactNode;
  /** What the control filters, e.g. "Wallets". */
  label: string;
  /** Shown while nothing is ticked, e.g. "All wallets". */
  allLabel: string;
  /** Shown when several are ticked, e.g. "3 wallets". */
  someLabel: (count: number) => string;
  options: FilterOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
}> = ({ icon, label, allLabel, someLabel, options, selected, onChange }) => {
  const shown =
    selected.length === 0
      ? allLabel
      : selected.length === 1
        ? (options.find((o) => o.value === selected[0])?.label ?? someLabel(1))
        : someLabel(selected.length);
  return (
    <DropdownMenu>
      <Trigger icon={icon} title={label} label={shown} />
      <DropdownMenuContent className="max-h-72 min-w-48 overflow-y-auto">
        {options.map((o) => (
          <DropdownMenuCheckboxItem
            key={o.value}
            checked={selected.includes(o.value)}
            onCheckedChange={(on) => onChange(on ? [...selected, o.value] : selected.filter((v) => v !== o.value))}
            closeOnClick={false}
          >
            {o.label}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

/** The wallet picker most lists share. */
export const WalletFilter: React.FC<{
  wallets: { id: string; name: string }[];
  selected: string[];
  onChange: (selected: string[]) => void;
  icon?: React.ReactNode;
}> = ({ wallets, selected, onChange, icon }) => {
  const { t } = useI18n();
  return (
    <MultiSelectFilter
      icon={icon}
      label={t("filters.wallets")}
      allLabel={t("filters.allWallets")}
      someLabel={(count) => t("filters.someWallets", { count })}
      options={wallets.map((w) => ({ value: w.id, label: w.name }))}
      selected={selected}
      onChange={onChange}
    />
  );
};

/** The dashed box a list shows when it is empty, or when the filters hide everything. */
export const EmptyList: React.FC<{ filtered: boolean; emptyText: string }> = ({ filtered, emptyText }) => {
  const { t } = useI18n();
  return (
    <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
      {filtered ? t("filters.noMatch") : emptyText}
    </div>
  );
};
