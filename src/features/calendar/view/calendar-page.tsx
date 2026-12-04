import React from "react";
import { FinancialCalendar } from "../components/financial-calendar";
import { useCalendarPage } from "../hooks/use-calendar-page";
import { TransactionFilterBar } from "@/features/transactions";

export const CalendarPage: React.FC = () => {
  const { transactions, txFilters, wallets, categoryOptions, t } = useCalendarPage();

  return (
    <div className="space-y-6">
      <div className="hidden lg:block">
        <h1 className="text-2xl font-bold tracking-tight">{t("calendar.pageTitle")}</h1>
        <p className="hidden sm:block text-sm text-muted-foreground">
          {t("calendar.pageSubtitle")}
        </p>
      </div>

      <TransactionFilterBar
        filters={txFilters.filters}
        onChange={txFilters.setFilters}
        onClear={txFilters.clearFilters}
        activeCount={txFilters.activeFilters}
        wallets={wallets}
        categoryOptions={categoryOptions}
        showRange={false}
      />
      <FinancialCalendar transactions={transactions} />
    </div>
  );
};

export default CalendarPage;
