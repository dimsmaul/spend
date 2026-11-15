import type { WalletType } from "@/types";

export interface WalletFormResult {
  name: string;
  type: WalletType;
  balance: number;
  accountNumber: string | undefined;
  icon: string;
}
