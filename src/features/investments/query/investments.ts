import { supabase } from "@/lib/supabase";
import type { InvestmentHolding, InvestmentType } from "../types";

export async function fetchHoldings(): Promise<InvestmentHolding[]> {
  const { data, error } = await supabase
    .from("investment_holdings")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (data || []).map((h) => ({
    id: h.id,
    symbol: h.symbol,
    name: h.name,
    type: h.type as InvestmentType,
    units: Number(h.units),
    avg_buy_price: Number(h.avg_buy_price),
    current_price: Number(h.current_price),
    currency: h.currency || "IDR",
  }));
}

export async function createHolding(holding: Omit<InvestmentHolding, "id">): Promise<InvestmentHolding> {
  const { data, error } = await supabase
    .from("investment_holdings")
    .insert({
      symbol: holding.symbol,
      name: holding.name,
      type: holding.type,
      units: holding.units,
      avg_buy_price: holding.avg_buy_price,
      current_price: holding.current_price,
      currency: holding.currency || "IDR",
    })
    .select()
    .single();

  if (error) throw error;
  return {
    id: data.id,
    symbol: data.symbol,
    name: data.name,
    type: data.type as InvestmentType,
    units: Number(data.units),
    avg_buy_price: Number(data.avg_buy_price),
    current_price: Number(data.current_price),
    currency: data.currency,
  };
}

export async function updateHoldingPrice(id: string, newPrice: number): Promise<void> {
  const { error } = await supabase
    .from("investment_holdings")
    .update({ current_price: newPrice, last_synced_at: new Date().toISOString() })
    .eq("id", id);

  if (error) throw error;
}

export async function deleteHolding(id: string): Promise<void> {
  const { error } = await supabase.from("investment_holdings").delete().eq("id", id);
  if (error) throw error;
}
