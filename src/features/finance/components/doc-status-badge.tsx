import React from "react";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/i18n/useI18n";
import type { DocStatus } from "../types";

export const DocStatusBadge: React.FC<{ status: DocStatus }> = ({ status }) => {
  const { t } = useI18n();
  const variant = status === "PAID" ? "default" : status === "VOID" ? "outline" : "secondary";
  return <Badge variant={variant}>{t(`finance.documents.status_${status}`)}</Badge>;
};
