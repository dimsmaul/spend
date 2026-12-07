import React from "react";
import { Inbox, FileSpreadsheet, CheckCheck, Loader2, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useI18n } from "@/i18n";
import { RowsSkeleton } from "@/components/list-skeleton";
import { ListPagination } from "@/components/list-pagination";
import { ChoiceFilter, FilterBar, SearchFilter, WalletFilter } from "@/components/filters";
import { useInboxPage } from "../hooks/use-inbox-page";
import { useCsvImportForm } from "../hooks/use-csv-import-form";
import { InboxItemRow } from "../components/inbox-item-row";
import { CsvImportDialog } from "../components/csv-import-dialog";
import { InboxReviewDialog } from "../components/inbox-review-dialog";

export const InboxPage: React.FC = () => {
  const { t } = useI18n();
  const page = useInboxPage();
  const csvForm = useCsvImportForm(page.wallets, page.run);
  const pageIds = page.pagination.pageItems.map((i) => i.id);
  const pageSelected = pageIds.filter((id) => page.selectedIds.includes(id)).length;
  const selectedCount = page.selectedIds.length;
  const bulkBusy = page.isBusy("all") || page.isBusy("selected");

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold tracking-tight">{t("inbox.heading")}</h1>
          <p className="hidden sm:block text-sm text-muted-foreground">
            {t("inbox.description")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button onClick={csvForm.open} variant="outline" className="gap-1.5">
            <FileSpreadsheet className="h-4 w-4" /> {t("inbox.importCsv")}
          </Button>

          {page.inboxItems.length > 0 && (
            <Button onClick={page.handleApproveAll} disabled={bulkBusy} className="gap-1.5">
              {page.isBusy("all") ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />} {t(page.filters.active ? "inbox.approveShown" : "inbox.approveAll", { count: page.inboxItems.length })}
            </Button>
          )}
        </div>
      </div>

      {(page.actionError || page.loadError) && (
        <p role="alert" className="text-sm text-destructive">
          {page.actionError || t("common.loadFailed")}
        </p>
      )}

      {/* Inbox List */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center justify-between">
            <span>{t("inbox.listTitle")}</span>
            <Badge variant="secondary">{t("inbox.pending", { count: page.totalCount })}</Badge>
          </CardTitle>
          <CardDescription>
            {t("inbox.listDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {page.totalCount > 0 && (
            <FilterBar active={page.filters.active} onClear={page.filters.clear}>
              <SearchFilter
                value={page.filters.values.q}
                onChange={(q) => page.filters.set({ q })}
                placeholder={t("filters.search")}
              />
              <ChoiceFilter
                label={t("filters.type")}
                value={page.filters.values.type}
                onChange={(type) => page.filters.set({ type })}
                options={[
                  { value: "ALL", label: t("filters.allTypes") },
                  { value: "EXPENSE", label: t("common.expense") },
                  { value: "INCOME", label: t("common.income") },
                  { value: "TRANSFER", label: t("common.transfer") },
                ]}
              />
              <ChoiceFilter
                label={t("inbox.source")}
                value={page.filters.values.source}
                onChange={(source) => page.filters.set({ source })}
                options={[
                  { value: "ALL", label: t("inbox.allSources") },
                  { value: "BANK_CSV", label: t("inbox.badgeCsv") },
                  { value: "BANK_PDF", label: t("inbox.badgePdf") },
                  { value: "RECEIPT", label: t("inbox.badgeReceipt") },
                  { value: "RECURRING", label: t("inbox.badgeRecurring") },
                  { value: "MANUAL", label: t("inbox.badgeManual") },
                ]}
              />
              <WalletFilter
                wallets={page.wallets}
                selected={page.filters.values.wallet}
                onChange={(wallet) => page.filters.set({ wallet })}
              />
            </FilterBar>
          )}
          {page.isLoading ? (
            <RowsSkeleton count={4} />
          ) : page.totalCount > 0 && page.inboxItems.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">{t("filters.noMatch")}</p>
          ) : page.inboxItems.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground space-y-2">
              <Inbox className="h-10 w-10 mx-auto text-muted-foreground/60" />
              <p className="text-sm font-medium">{t("inbox.emptyTitle")}</p>
              <p className="text-xs">
                {t("inbox.emptyDesc")}
              </p>
            </div>
          ) : (
            <>
            <div className="flex flex-wrap items-center gap-3 border-b pb-3">
              <Checkbox
                checked={pageSelected > 0 && pageSelected === pageIds.length}
                indeterminate={pageSelected > 0 && pageSelected < pageIds.length}
                disabled={bulkBusy}
                onCheckedChange={(checked) => page.toggleSelected(pageIds, checked === true)}
                aria-label={t("inbox.selectPage")}
              />
              <span className="text-sm text-muted-foreground">
                {selectedCount ? t("inbox.selectedCount", { count: selectedCount }) : t("inbox.selectPage")}
              </span>
              {selectedCount > 0 && (
                <div className="ml-auto flex items-center gap-1.5">
                  <Button size="sm" onClick={page.handleApproveSelected} disabled={bulkBusy} className="gap-1 text-xs">
                    {page.isBusy("selected") ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}{" "}
                    {t("inbox.approveSelected", { count: selectedCount })}
                  </Button>
                  <Button size="sm" variant="outline" onClick={page.handleDiscardSelected} disabled={bulkBusy} className="gap-1 text-xs">
                    <Trash2 className="h-3.5 w-3.5" /> {t("inbox.discardSelected", { count: selectedCount })}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={page.clearSelection} disabled={bulkBusy} className="text-xs">
                    {t("inbox.clearSelection")}
                  </Button>
                </div>
              )}
            </div>
            {page.pagination.pageItems.map((item) => (
              <InboxItemRow
                key={item.id}
                item={item}
                busy={page.isBusy(item.id) || bulkBusy}
                selected={page.selectedIds.includes(item.id)}
                onSelect={(id, on) => page.toggleSelected([id], on)}
                onApprove={page.handleApprove}
                onDiscard={page.handleDiscard}
                onReview={page.setReviewId}
              />
            ))}
            </>
          )}
          <ListPagination
            page={page.pagination.page}
            pageCount={page.pagination.pageCount}
            onPageChange={page.pagination.setPage}
          />
        </CardContent>
      </Card>

      <CsvImportDialog state={csvForm} />
      <InboxReviewDialog item={page.reviewItem} wallets={page.wallets} onClose={() => page.setReviewId(null)} />
    </div>
  );
};
