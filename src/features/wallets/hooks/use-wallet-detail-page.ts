import { useParams, useNavigate, useLocation } from "react-router-dom";
import { useTransactions, useTransactionFilters, filterTransactions, categoryOptions } from "@/features/transactions";
import { useGoals } from "@/features/goals";
import { useWallet, useWallets } from "../query/queries";
import { getConnectedGoalsForWallet } from "../query/wallets";

export function useWalletDetailPage() {
  const { id: paramId } = useParams<{ id: string }>();
  const location = useLocation();
  const id = paramId || location.pathname.split("/").filter(Boolean).pop();
  const navigate = useNavigate();

  const { data: wallets = [] } = useWallets();
  const { data: directWallet, isLoading: isWalletLoading } = useWallet(id);
  const { data: transactions = [] } = useTransactions();
  const { data: goals = [] } = useGoals();

  const wallet = directWallet || wallets.find((w) => w.id === id) || null;

  // Filter transactions associated with this wallet
  const walletTransactions = wallet
    ? transactions.filter((tx) => tx.wallet_id === wallet.id || (tx as any).to_wallet_id === wallet.id)
    : [];

  const txFilters = useTransactionFilters();

  const connectedGoals = wallet ? getConnectedGoalsForWallet(wallet.id, goals, wallets) : [];

  return {
    wallet,
    isLoading: isWalletLoading && !wallet,
    walletTransactions: filterTransactions(walletTransactions, txFilters.filters, txFilters.range),
    hasTransactions: walletTransactions.length > 0,
    txFilters,
    categoryOptions: categoryOptions(walletTransactions),
    connectedGoals,
    goBack: () => navigate("/wallets"),
  };
}
