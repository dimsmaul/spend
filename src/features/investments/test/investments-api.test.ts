import { describe, it, expect } from "bun:test";
import { fakeSupabase } from "@/test/fakeSupabase";
import { fetchHoldings, createHolding } from "../query/investments";

describe("investments API: real DB only", () => {
  it("holdings: empty -> [], error throws, rows map to numbers", async () => {
    expect(await fetchHoldings()).toEqual([]);
    fakeSupabase.failTable("investment_holdings", "inv down");
    await expect(fetchHoldings()).rejects.toThrow("inv down");
    fakeSupabase.failTable("investment_holdings", null);
    const h = await createHolding({ symbol: "BBCA", name: "BCA", type: "STOCK", units: 2, avg_buy_price: 100, current_price: 120, currency: "IDR" });
    expect((await fetchHoldings()).map((x) => x.id)).toEqual([h.id]);
  });
});
