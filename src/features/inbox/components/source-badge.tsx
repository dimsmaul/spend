import React from "react";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n";

export const SourceBadge: React.FC<{ source: string }> = ({ source }) => {
  const { t } = useI18n();
  switch (source) {
    case "CSV_IMPORT":
    case "BANK_CSV":
      return <Badge variant="outline" className="text-[10px] px-1.5 py-0">{t("inbox.badgeCsv")}</Badge>;
    case "BANK_PDF":
      return <Badge variant="outline" className="text-[10px] px-1.5 py-0">{t("inbox.badgePdf")}</Badge>;
    case "RECEIPT_SCAN":
    case "RECEIPT":
      return <Badge variant="outline" className="text-[10px] px-1.5 py-0">{t("inbox.badgeReceipt")}</Badge>;
    case "RECURRING":
      return <Badge variant="outline" className="text-[10px] px-1.5 py-0">{t("inbox.badgeRecurring")}</Badge>;
    default:
      return <Badge variant="outline" className="text-[10px] px-1.5 py-0">{t("inbox.badgeManual")}</Badge>;
  }
};
