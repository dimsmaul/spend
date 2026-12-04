import React from "react";
import { Plus, ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n/useI18n";
import { CardGridSkeleton } from "@/components/list-skeleton";
import { ListPagination } from "@/components/list-pagination";
import { ChoiceFilter, EmptyList, FilterBar, SearchFilter } from "@/components/filters";
import { useWalletsPage } from "../hooks/use-wallets-page";
import { useWalletForm } from "../hooks/use-wallet-form";
import { useTransferForm } from "../hooks/use-transfer-form";
import { useLinkGoalsForm } from "../hooks/use-link-goals-form";
import { WalletsSummary } from "../components/wallets-summary";
import { WalletCard } from "../components/wallet-card";
import { WalletFormDialog } from "../components/wallet-form-dialog";
import { TransferDialog } from "../components/transfer-dialog";
import { LinkGoalsDialog } from "../components/link-goals-dialog";

export const WalletsPage: React.FC = () => {
  const { t } = useI18n();
  const page = useWalletsPage();
  const walletForm = useWalletForm();
  const transferForm = useTransferForm(page.wallets);
  const linkForm = useLinkGoalsForm(page.wallets, page.goals);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold tracking-tight">{t("wallets.title")}</h1>
          <p className="hidden sm:block text-sm text-muted-foreground">{t("wallets.subtitle")}</p>
        </div>

        <div className="flex items-center gap-2">
          <Button onClick={transferForm.open} variant="outline" className="gap-1.5">
            <ArrowRightLeft className="h-4 w-4" /> {t("wallets.transferButton")}
          </Button>

          <Button onClick={walletForm.openCreate} className="gap-1.5">
            <Plus className="h-4 w-4" /> {t("wallets.addButton")}
          </Button>
        </div>
      </div>

      {(page.pageError || page.walletsError) && (
        <p role="alert" className="text-sm text-destructive">
          {page.pageError || t("wallets.errors.loadFailed")}
        </p>
      )}

      <WalletsSummary
        totalBalance={page.totalBalance}
        count={page.wallets.length}
        bankCount={page.bankCount}
        ewalletCount={page.ewalletCount}
      />

      <FilterBar active={page.filters.active} onClear={page.filters.clear}>
        <SearchFilter
          value={page.filters.values.q}
          onChange={(q) => page.filters.set({ q })}
          placeholder={t("filters.searchName")}
        />
        <ChoiceFilter
          label={t("filters.type")}
          value={page.filters.values.type}
          onChange={(type) => page.filters.set({ type })}
          options={[
            { value: "ALL", label: t("filters.allTypes") },
            ...(["BANK", "E_WALLET", "CASH", "INVESTMENT"] as const).map((type) => ({
              value: type,
              label: t(`wallets.types.${type}`),
            })),
          ]}
        />
      </FilterBar>

      {/* Empty state */}
      {!page.isLoading && page.cards.length === 0 && !page.walletsError && (
        <EmptyList filtered={page.wallets.length > 0} emptyText={t("wallets.empty")} />
      )}

      {/* Wallets Grid */}
      {page.isLoading && <CardGridSkeleton count={6} columns={3} />}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {page.pagination.pageItems.map((c) => (
          <WalletCard
            key={c.wallet.id}
            wallet={c.wallet}
            connectedGoals={c.connectedGoals}
            deleteDisabled={page.deletingId === c.wallet.id}
            onEdit={walletForm.openEdit}
            onDelete={page.remove}
            onLinkGoals={linkForm.open}
          />
        ))}
      </div>
      <ListPagination
        page={page.pagination.page}
        pageCount={page.pagination.pageCount}
        onPageChange={page.pagination.setPage}
      />

      <WalletFormDialog state={walletForm} />
      <TransferDialog state={transferForm} />
      <LinkGoalsDialog state={linkForm} />
    </div>
  );
};
