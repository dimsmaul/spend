import {
  ALL_DATES,
  categoryOptions,
  filterTransactions,
  useTransactionFilters,
  useTransactions,
} from "@/features/transactions";
import { useWallets } from "@/features/wallets";
import { useI18n } from "@/i18n";

export function useCalendarPage() {
  const { data: transactions = [] } = useTransactions();
  const { data: wallets = [] } = useWallets();
  const txFilters = useTransactionFilters();
  const { t } = useI18n();
  return {
    // The calendar picks its own month, so the filters leave dates alone.
    transactions: filterTransactions(transactions, txFilters.filters, ALL_DATES),
    txFilters,
    wallets,
    categoryOptions: categoryOptions(transactions),
    t,
  };
}
