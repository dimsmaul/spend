import React from "react";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SignedAmount } from "@/components/signed-amount";
import { useI18n } from "@/i18n";
import { useTransactions } from "@/features/transactions/query/queries";
import { useWallets } from "@/features/wallets/query/queries";
import { useCategories } from "@/features/categories/query/queries";
import { balanceImpact, resolveWallet } from "../domain/actions";
import { describeChange, recordLabel } from "../domain/receipt";
import { movableTransactions } from "../query/apply-proposal";
import type { useAdvisorChat } from "../hooks/use-advisor-chat";
import { BulkProposal } from "./bulk-proposal";

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The change the advisor proposed, with what it will do to each balance. Nothing is saved before Confirm. */
export const ProposalCard: React.FC<{ chat: ReturnType<typeof useAdvisorChat> }> = ({ chat }) => {
  const { t, formatCurrency } = useI18n();
  const wallets = useWallets();
  const proposal = chat.offer?.proposal ?? null;
  const transactions = useTransactions();
  const categories = useCategories();
  if (!chat.offer) return null;

  /** The card, with Confirm when something can be applied and, for an import, a second choice. */
  const shell = (body: React.ReactNode, onConfirm?: () => void, alternative?: { label: string; onClick: () => void }) => (
    <div role="region" aria-label={t("advisor.action.title")} className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-sm">
      <p className="font-medium">{t("advisor.action.title")}</p>
      {body}
      {chat.applyError && (
        <p role="alert" className="text-destructive">
          {chat.applyError}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button variant="outline" size="sm" disabled={chat.applying} onClick={chat.dismissOffer}>
          {t("advisor.action.dismiss")}
        </Button>
        {alternative && (
          <Button variant="outline" size="sm" disabled={chat.applying} onClick={alternative.onClick}>
            {alternative.label}
          </Button>
        )}
        {onConfirm && (
          <Button size="sm" disabled={chat.applying} onClick={onConfirm}>
            {chat.applying ? t("advisor.action.applying") : t("advisor.action.confirm")}
          </Button>
        )}
      </div>
    </div>
  );

  const problem = (key: string, params?: Record<string, string>) => shell(<p className="text-destructive">{t(key, params)}</p>);
  const balanceLine = (name: string, before: number, after: number) => (
    <li key={name} className="flex flex-wrap items-center gap-1.5">
      <span className="font-medium">{name}</span>
      <span className="text-muted-foreground">{formatCurrency(before)}</span>
      <ArrowRight className="size-3 text-muted-foreground" />
      <span>{formatCurrency(after)}</span>
    </li>
  );

  if (chat.offer.error || !proposal) return problem(chat.offer.error ?? "advisor.action.invalid");
  if (proposal.kind === "bulk") {
    return <BulkProposal bulk={proposal.bulk} shell={shell} onConfirm={(plan) => chat.confirmOffer({ kind: "bulk", plan })} />;
  }
  if (wallets.isLoading || (proposal.kind === "move" && transactions.isLoading)) {
    return shell(<p className="text-muted-foreground">{t("common.loading")}</p>);
  }
  if (wallets.isError || (proposal.kind === "move" && transactions.isError)) return problem("common.loadFailed");

  const list = wallets.data ?? [];
  const missing = (name: string) => problem("advisor.action.unknownWallet", { name });

  if (proposal.kind === "changes") {
    const refs = chat.offer.refs ?? new Map();
    const words = { t, money: formatCurrency };
    return shell(
      <>
        <p>
          {proposal.changes.every((change) => change.op === "delete")
            ? t("advisor.action.deleteSummary", { count: proposal.changes.length })
            : t("advisor.action.confirmSummary", { count: proposal.changes.length })}
        </p>
        <ul className="flex flex-col gap-1">
          {proposal.changes.map((change, i) => (
            <li key={i}>{change.op === "delete" ? recordLabel(change, refs, words) : describeChange(change, refs, words)}</li>
          ))}
        </ul>
        {proposal.changes.some((change) => change.op === "delete") && (
          <p className="text-xs text-muted-foreground">{t("advisor.action.deleteNote")}</p>
        )}
      </>,
      () => chat.confirmOffer({ kind: "changes", changes: proposal.changes }),
    );
  }

  if (proposal.kind === "import") {
    const wallet = resolveWallet(proposal.wallet, list);
    if (!wallet) return missing(proposal.wallet);
    const change = sum(proposal.rows.map(balanceImpact));
    // Budgets only count categories that exist, so a new name is pointed out before saving.
    const known = new Set((categories.data ?? []).map((category) => category.name));
    const unknown = categories.data ? [...new Set(proposal.rows.map((row) => row.category))].filter((name) => !known.has(name)) : [];
    return shell(
      <>
        <p>{t("advisor.action.importSummary", { count: proposal.rows.length, wallet: wallet.name })}</p>
        <div className="max-h-64 overflow-y-auto rounded-lg border">
          <table className="w-full text-xs">
            <tbody>
              {proposal.rows.map((row, i) => (
                <tr key={i} className="border-b last:border-0">
                  <td className="px-2 py-1.5 whitespace-nowrap text-muted-foreground">{row.date}</td>
                  <td className="px-2 py-1.5">
                    <span className="block">{row.description}</span>
                    <span className="text-muted-foreground">{row.category}</span>
                  </td>
                  <td className="px-2 py-1.5 text-right whitespace-nowrap">
                    <SignedAmount type={row.type} amount={row.amount} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="flex flex-col gap-1">{balanceLine(wallet.name, wallet.balance, wallet.balance + change)}</ul>
        <p className="text-xs text-muted-foreground">{t("advisor.action.balanceNote")}</p>
        <p className="text-xs text-muted-foreground">{t("advisor.action.inboxNote")}</p>
        {unknown.length > 0 && (
          <p className="text-xs text-amber-700 dark:text-amber-400">
            {t("advisor.action.unknownCategories", { list: unknown.join(", ") })}
          </p>
        )}
      </>,
      () => chat.confirmOffer({ kind: "import", walletId: wallet.id, walletName: wallet.name, rows: proposal.rows }),
      {
        label: t("advisor.action.toInbox"),
        onClick: () => chat.confirmOffer({ kind: "import", walletId: wallet.id, walletName: wallet.name, rows: proposal.rows, inbox: true }),
      },
    );
  }

  const from = resolveWallet(proposal.from, list);
  const to = resolveWallet(proposal.to, list);
  if (!from) return missing(proposal.from);
  if (!to) return missing(proposal.to);
  if (from.id === to.id) return problem("advisor.action.invalid");
  // Amounts are in the wallet's currency: moving rows to another currency would change their worth.
  if ((from.currency || "") !== (to.currency || "")) return problem("transactions.errors.walletCurrencyChange");
  const moving = movableTransactions(transactions.data ?? [], from.id);
  if (moving.length === 0) return problem("advisor.action.nothingToMove", { name: from.name });
  const change = sum(moving.map(balanceImpact));
  return shell(
    <>
      <p>{t("advisor.action.moveSummary", { count: moving.length, from: from.name, to: to.name })}</p>
      <ul className="flex flex-col gap-1">
        {balanceLine(from.name, from.balance, from.balance - change)}
        {balanceLine(to.name, to.balance, to.balance + change)}
      </ul>
      <p className="text-xs text-muted-foreground">{t("advisor.action.moveNote")}</p>
    </>,
    () => chat.confirmOffer({ kind: "move", toWalletId: to.id, from: from.name, to: to.name, transactions: moving }),
  );
};
