export type InvestmentType = "STOCK" | "CRYPTO" | "GOLD" | "MUTUAL_FUND" | "DEPOSITO";

export interface InvestmentHolding {
  id: string;
  symbol: string;
  name: string;
  type: InvestmentType;
  units: number;
  avg_buy_price: number;
  current_price: number;
  currency: string;
}
