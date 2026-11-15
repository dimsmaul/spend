import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthorizedUsers } from "@/features/members";
import { useTransactions } from "@/features/transactions";
import { useWallets } from "@/features/wallets";
import { useAuth } from "@/stores/authStore";
import { usePwaInstall } from "@/hooks/usePwaInstall";
import { useI18n } from "@/i18n";
import { useProfile } from "../query/queries";
import { exportCsv, exportJson } from "./profile-export";

export function useProfilePage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { data: profile } = useProfile();
  const { data: transactions = [] } = useTransactions();
  const { data: wallets = [] } = useWallets();
  const { isInstallable, isStandalone, promptToInstall } = usePwaInstall();

  const [name, setName] = useState(user?.user_metadata?.name || profile?.name || "");
  const [email] = useState(user?.email || profile?.email || "");
  const [currency, setCurrency] = useState(profile?.currency || "IDR");
  const [useDecimals, setUseDecimals] = useState(profile?.use_decimals || false);
  const [pinEnabled, setPinEnabled] = useState(profile?.pin_enabled || false);
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);

  const { data: authorizedUsers = [] } = useAuthorizedUsers();
  const totalMembers = authorizedUsers.length;
  const activeMembers = authorizedUsers.filter((u) => u.status === "active").length;
  const invitedMembers = authorizedUsers.filter((u) => u.status === "invited").length;

  return {
    user,
    signOut,
    name,
    setName,
    email,
    currency,
    setCurrency,
    useDecimals,
    toggleDecimals: () => setUseDecimals(!useDecimals),
    pinEnabled,
    markPinEnabled: () => setPinEnabled(true),
    isInviteDialogOpen,
    setIsInviteDialogOpen,
    totalMembers,
    activeMembers,
    invitedMembers,
    isInstallable,
    isStandalone,
    promptToInstall,
    goToMembers: () => navigate("/members"),
    goToLogin: () => navigate("/login"),
    exportJson: () => exportJson({ user: { name, email, currency }, wallets, transactions }),
    exportCsv: () => exportCsv(t("profile.csvHeader"), transactions),
  };
}
