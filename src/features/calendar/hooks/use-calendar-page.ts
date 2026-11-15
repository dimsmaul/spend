import { useTransactions } from "@/features/transactions";
import { useI18n } from "@/i18n";

export function useCalendarPage() {
  const { data: transactions = [] } = useTransactions();
  const { t } = useI18n();
  return { transactions, t };
}
