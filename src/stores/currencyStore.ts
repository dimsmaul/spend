import { create } from "zustand";

interface CurrencyState {
  /** The app-wide base currency (Settings): totals, budgets and goals are in it. */
  base: string;
  /** This member's "Show decimals" setting; it only changes how rupiah is shown. */
  useDecimals: boolean;
  set: (values: Partial<Pick<CurrencyState, "base" | "useDecimals">>) => void;
}

/** What formatCurrency needs everywhere, kept in step with the saved settings by useCurrencySync. */
export const useCurrencyStore = create<CurrencyState>((set) => ({
  base: "IDR",
  useDecimals: false,
  set: (values) => set(values),
}));
