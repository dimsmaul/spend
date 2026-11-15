import React from "react";
import { FinancialCalendar } from "../components/financial-calendar";
import { useCalendarPage } from "../hooks/use-calendar-page";

export const CalendarPage: React.FC = () => {
  const { transactions, t } = useCalendarPage();

  return (
    <div className="space-y-6">
      <div className="hidden lg:block">
        <h1 className="text-2xl font-bold tracking-tight">{t("calendar.pageTitle")}</h1>
        <p className="hidden sm:block text-sm text-muted-foreground">
          {t("calendar.pageSubtitle")}
        </p>
      </div>

      <FinancialCalendar transactions={transactions} />
    </div>
  );
};

export default CalendarPage;
