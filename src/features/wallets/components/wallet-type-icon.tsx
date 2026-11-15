import React from "react";
import { Landmark, Coins, Smartphone } from "lucide-react";

interface WalletTypeIconProps {
  type: string;
  className?: string;
}

export const WalletTypeIcon: React.FC<WalletTypeIconProps> = ({ type, className = "h-4 w-4" }) => {
  switch (type) {
    case "BANK":
      return <Landmark className={className} />;
    case "E_WALLET":
    case "E-WALLET":
      return <Smartphone className={className} />;
    default:
      return <Coins className={className} />;
  }
};
