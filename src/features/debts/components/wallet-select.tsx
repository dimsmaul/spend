import React from "react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useI18n } from "@/i18n/useI18n";
import type { Wallet } from "@/types";

interface WalletSelectProps {
  id?: string;
  wallets: Wallet[];
  value: string;
  onChange: (value: string) => void;
}

export const WalletSelect: React.FC<WalletSelectProps> = ({ id, wallets, value, onChange }) => {
  const { t } = useI18n();
  return (
    <Select value={value} onValueChange={(val) => val && onChange(val)}>
      <SelectTrigger id={id}>
        <SelectValue placeholder={t("common.selectWallet")} />
      </SelectTrigger>
      <SelectContent>
        {wallets.map((w) => (
          <SelectItem key={w.id} value={w.id}>
            {w.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
};
