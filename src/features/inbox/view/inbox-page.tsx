import React from "react";
import { Inbox, FileSpreadsheet, CheckCheck, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";
import { RowsSkeleton } from "@/components/list-skeleton";
import { ListPagination } from "@/components/list-pagination";
import { useInboxPage } from "../hooks/use-inbox-page";
import { useCsvImportForm } from "../hooks/use-csv-import-form";
import { InboxItemRow } from "../components/inbox-item-row";
import { CsvImportDialog } from "../components/csv-import-dialog";

export const InboxPage: React.FC = () => {
  const { t } = useI18n();
  const page = useInboxPage();
  const csvForm = useCsvImportForm(page.wallets, page.run);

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
            <Button onClick={page.handleApproveAll} disabled={page.isBusy("all")} className="gap-1.5">
              {page.isBusy("all") ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCheck className="h-4 w-4" />} {t("inbox.approveAll", { count: page.inboxItems.length })}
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
            <Badge variant="secondary">{t("inbox.pending", { count: page.inboxItems.length })}</Badge>
          </CardTitle>
          <CardDescription>
            {t("inbox.listDesc")}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {page.isLoading ? (
            <RowsSkeleton count={4} />
          ) : page.inboxItems.length === 0 ? (
            <div className="py-12 text-center text-muted-foreground space-y-2">
              <Inbox className="h-10 w-10 mx-auto text-muted-foreground/60" />
              <p className="text-sm font-medium">{t("inbox.emptyTitle")}</p>
              <p className="text-xs">
                {t("inbox.emptyDesc")}
              </p>
            </div>
          ) : (
            page.pagination.pageItems.map((item) => (
              <InboxItemRow
                key={item.id}
                item={item}
                busy={page.isBusy(item.id) || page.isBusy("all")}
                onApprove={page.handleApprove}
                onDiscard={page.handleDiscard}
              />
            ))
          )}
          <ListPagination
            page={page.pagination.page}
            pageCount={page.pagination.pageCount}
            onPageChange={page.pagination.setPage}
          />
        </CardContent>
      </Card>

      <CsvImportDialog state={csvForm} />
    </div>
  );
};
