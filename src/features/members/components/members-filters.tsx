import React from "react";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useI18n } from "@/i18n";
import type { StatusFilter } from "../types";

interface MembersFiltersProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  statusFilter: StatusFilter;
  onStatusChange: (value: StatusFilter) => void;
  totalCount: number;
  activeCount: number;
  invitedCount: number;
}

export const MembersFilters: React.FC<MembersFiltersProps> = ({
  searchQuery,
  onSearchChange,
  statusFilter,
  onStatusChange,
  totalCount,
  activeCount,
  invitedCount,
}) => {
  const { t } = useI18n();

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="relative min-w-[200px]">
        <Search className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
        <Input
          placeholder={t("members.searchPlaceholder")}
          data-testid="members-search-input"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          className="pl-8 h-8 text-xs"
        />
      </div>

      <Tabs value={statusFilter} onValueChange={(val) => onStatusChange(val as StatusFilter)}>
        <TabsList>
          <TabsTrigger value="ALL" data-testid="filter-status-all" className="text-xs">
            {t("members.filterAll", { count: totalCount })}
          </TabsTrigger>
          <TabsTrigger value="active" data-testid="filter-status-active" className="text-xs">
            {t("members.filterActive", { count: activeCount })}
          </TabsTrigger>
          <TabsTrigger value="invited" data-testid="filter-status-invited" className="text-xs">
            {t("members.filterInvited", { count: invitedCount })}
          </TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
  );
};
