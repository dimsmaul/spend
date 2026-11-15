import { describe, it, expect } from "bun:test";
import {
  createWallet,
  fetchWallets,
  fetchWalletById,
  updateWallet,
  updateWalletGoals,
  transferBetweenWallets,
  deleteWallet,
} from "../query/wallets";
import { makeWalletSchema } from "../validation/wallet-schemas";
import { toWalletFormResult, institutionToType, matchInstitutionCode } from "../hooks/wallet-utils";
import { fakeSupabase } from "@/test/fakeSupabase";

const BCA = "11111111-1111-1111-1111-111111111111";
const MANDIRI = "22222222-2222-2222-2222-222222222222";
const walletRow = (id: string) => fakeSupabase.tables.wallets.find((w) => w.id === id)!;
const goalRow = (id: string) => fakeSupabase.tables.goals.find((g) => g.id === id)!;

describe("A. Wallets: account number round-trip and real errors", () => {
  it("createWallet persists account_number and fetchWallets returns it", async () => {
    const created = await createWallet({
      name: "BCA Gaji",
      type: "BANK",
      balance: 1000,
      currency: "IDR",
      accountNumber: "8012938192",
    });
    expect(created.accountNumber).toBe("8012938192");
    expect(walletRow(created.id).account_number).toBe("8012938192");

    const fetched = (await fetchWallets()).find((w) => w.id === created.id)!;
    expect(fetched.accountNumber).toBe("8012938192");
    expect(fetched.account_number).toBe("8012938192");
    expect((await fetchWalletById(created.id))?.accountNumber).toBe("8012938192");
  });

  it("updateWallet saves account number, sends only real columns, and can clear it", async () => {
    await updateWallet(BCA, { name: "BCA Baru", type: "BANK", balance: 42, accountNumber: "0811-222" });
    const row = walletRow(BCA);
    expect(row.account_number).toBe("0811-222");
    expect(row.name).toBe("BCA Baru");
    expect(row.balance).toBe(42);
    expect("accountNumber" in row).toBe(false);

    const cleared = await updateWallet(BCA, { accountNumber: "" });
    expect(walletRow(BCA).account_number).toBeNull();
    expect(cleared.accountNumber).toBeUndefined();
  });

  it("surfaces Supabase errors instead of returning fake wallets", async () => {
    fakeSupabase.failTable("wallets", "permission denied");
    await expect(fetchWallets()).rejects.toThrow("permission denied");
    await expect(createWallet({ name: "x", type: "CASH", balance: 0, currency: "IDR" })).rejects.toThrow(
      "permission denied"
    );
    await expect(updateWallet(BCA, { name: "x" })).rejects.toThrow("permission denied");
    await expect(deleteWallet(BCA)).rejects.toThrow("permission denied");
  });

  it("returns an empty list (no seed data) when the table is empty", async () => {
    fakeSupabase.tables.wallets = [];
    expect(await fetchWallets()).toEqual([]);
    expect(await fetchWalletById("nope")).toBeNull();
    await expect(updateWallet("nope", { name: "x" })).rejects.toThrow("wallets.errors.notFound");
  });

  it("unlinking a goal also clears the legacy goal.wallet_id so it really disconnects", async () => {
    // g1 is linked to BCA via both wallet.goal_ids and goal.wallet_id
    await updateWalletGoals(BCA, []);
    expect(walletRow(BCA).goal_ids).toEqual([]);
    expect(goalRow("g1").wallet_id).toBeNull();
    expect(goalRow("g2").wallet_id).toBe(MANDIRI); // untouched
  });

  it("transfer moves balance (amount + fee out, amount in) and records a TRANSFER row", async () => {
    await transferBetweenWallets({ fromWalletId: BCA, toWalletId: MANDIRI, amount: 1000, adminFee: 25 });
    expect(walletRow(BCA).balance).toBe(14500000 - 1025);
    expect(walletRow(MANDIRI).balance).toBe(8250000 + 1000);
    const tx = fakeSupabase.tables.transactions.find((t) => t.type === "TRANSFER")!;
    expect(tx.admin_fee).toBe(25);
  });

  it("transfer rejects same wallet and non-positive amounts without touching balances", async () => {
    await expect(transferBetweenWallets({ fromWalletId: BCA, toWalletId: BCA, amount: 1 })).rejects.toThrow(
      "wallets.errors.sameWallet"
    );
    await expect(transferBetweenWallets({ fromWalletId: BCA, toWalletId: MANDIRI, amount: 0 })).rejects.toThrow(
      "wallets.errors.invalidAmount"
    );
    expect(walletRow(BCA).balance).toBe(14500000);
  });
});

describe("A. WalletForm (shared by create and edit)", () => {
  const ok = { institutionCode: "bca", type: "BANK" as const, name: "BCA", accountNumber: "123 456-7", balance: "10" };

  it("validates identically for both modals", () => {
    // the schema takes `t`; identity keeps the i18n keys as messages
    const schema = makeWalletSchema((key) => key);
    const validate = (v: typeof ok) => {
      const res = schema.safeParse(v);
      return res.success ? null : res.error.issues[0].message;
    };
    expect(validate(ok)).toBeNull();
    expect(validate({ ...ok, name: "  " })).toBe("wallets.form.errors.nameRequired");
    expect(validate({ ...ok, balance: "abc" })).toBe("wallets.form.errors.balanceInvalid");
    expect(validate({ ...ok, accountNumber: "12ab" })).toBe("wallets.form.errors.accountInvalid");
    expect(validate({ ...ok, accountNumber: "", balance: "" })).toBeNull();
  });

  it("maps institution to type and normalises the result", () => {
    expect(institutionToType("gopay")).toBe("E_WALLET");
    expect(institutionToType("cash")).toBe("CASH");
    expect(institutionToType("bca")).toBe("BANK");
    expect(matchInstitutionCode("GoPay Belanja")).toBe("gopay");
    expect(toWalletFormResult({ ...ok, accountNumber: " ", balance: "" })).toEqual({
      name: "BCA",
      type: "BANK",
      balance: 0,
      accountNumber: undefined,
      icon: "Landmark",
    });
  });
});

