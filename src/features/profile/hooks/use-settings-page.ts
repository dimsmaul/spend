import { useState } from "react";
import { useTransactions } from "@/features/transactions";
import { useWallets } from "@/features/wallets";
import { useAuth } from "@/stores/authStore";
import { useI18n } from "@/i18n";
import { useProfile } from "../query/queries";
import { exportCsv, exportJson } from "./profile-export";

/** What the settings page keeps: number format, the PIN lock and the data backup. */
export function useSettingsPage() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: profile } = useProfile();
  const { data: transactions = [] } = useTransactions();
  const { data: wallets = [] } = useWallets();

  const [currency, setCurrency] = useState(profile?.currency || "IDR");
  const [useDecimals, setUseDecimals] = useState(profile?.use_decimals || false);
  const [pinEnabled, setPinEnabled] = useState(profile?.pin_enabled || false);

  const name = user?.user_metadata?.name || profile?.name || "";
  const email = user?.email || profile?.email || "";

  return {
    currency,
    setCurrency,
    useDecimals,
    toggleDecimals: () => setUseDecimals(!useDecimals),
    pinEnabled,
    markPinEnabled: () => setPinEnabled(true),
    exportJson: () => exportJson({ user: { name, email, currency }, wallets, transactions }),
    exportCsv: () => exportCsv(t("profile.csvHeader"), transactions),
  };
}
