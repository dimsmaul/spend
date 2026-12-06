import { useState } from "react";
import { useBaseCurrency, useSaveBaseCurrency } from "@/features/currency";
import { useCurrencyStore } from "@/stores/currencyStore";
import { useTransactions } from "@/features/transactions";
import { useWallets } from "@/features/wallets";
import { useAuth } from "@/stores/authStore";
import { useI18n } from "@/i18n";
import { useProfile, useUpdateProfile } from "../query/queries";
import { exportCsv, exportJson } from "./profile-export";

/**
 * What the settings page keeps: the base currency (app-wide, fixed once anything is recorded),
 * this member's decimals setting, the PIN lock and the data backup.
 */
export function useSettingsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { data: transactions = [] } = useTransactions();
  const { data: wallets = [] } = useWallets();

  const { data: currency = "IDR" } = useBaseCurrency();
  const saveBase = useSaveBaseCurrency();
  const updateProfile = useUpdateProfile();
  const useDecimals = useCurrencyStore((s) => s.useDecimals);
  const setCurrencyStore = useCurrencyStore((s) => s.set);
  const [currencyError, setCurrencyError] = useState<string | null>(null);
  const [pinEnabled, setPinEnabled] = useState(profile?.pin_enabled || false);

  const name = user?.user_metadata?.name || profile?.name || "";
  const email = user?.email || profile?.email || "";

  const setCurrency = async (base: string) => {
    setCurrencyError(null);
    try {
      await saveBase.mutateAsync(base);
    } catch (err) {
      setCurrencyError(t(err instanceof Error ? err.message : "common.somethingWrong"));
    }
  };

  const toggleDecimals = async () => {
    const next = !useDecimals;
    setCurrencyStore({ useDecimals: next }); // shows at once; the saved profile catches up
    try {
      await updateProfile.mutateAsync({ use_decimals: next });
    } catch (err) {
      setCurrencyStore({ useDecimals: !next });
      setCurrencyError(t(err instanceof Error ? err.message : "common.somethingWrong"));
    }
  };

  return {
    currency,
    setCurrency,
    // every saved base amount is in the base currency, so it cannot change once anything is recorded
    currencyLocked: transactions.length > 0,
    currencyError,
    useDecimals,
    toggleDecimals,
    pinEnabled,
    markPinEnabled: () => setPinEnabled(true),
    exportJson: () => exportJson({ user: { name, email, currency }, wallets, transactions }),
    exportCsv: () => exportCsv(t("profile.csvHeader"), transactions),
  };
}
