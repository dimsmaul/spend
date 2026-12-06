import React from "react";
import { Navigate } from "react-router-dom";
import { useTenantAccess } from "@/features/tenant";
import { useI18n } from "@/i18n/useI18n";
import * as svc from "@/lib/services";

interface Props {
  /** The read permission the page needs; without it the page shows a "no access" note. */
  permission?: string;
  title: string;
  description?: string;
  children: React.ReactNode;
  /** Buttons shown beside the title. */
  actions?: React.ReactNode;
}

const Inner: React.FC<Props> = ({ permission, title, description, actions, children }) => {
  const { t } = useI18n();
  const { active, can, isLoading } = useTenantAccess();

  if (isLoading) return <p className="text-sm text-muted-foreground">{t("common.loading")}</p>;
  if (!active) {
    return (
      <p data-testid="finance-none" className="text-sm text-muted-foreground">
        {t("finance.noneActive")}
      </p>
    );
  }
  if (permission && !can(permission)) {
    return (
      <p data-testid="finance-forbidden" className="text-sm text-muted-foreground">
        {t("finance.errors.forbidden")}
      </p>
    );
  }
  return (
    // keyed by company: switching company drops the page's local state
    <div key={active.id} className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="hidden lg:block">
          <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex gap-2">{actions}</div>}
      </div>
      {children}
    </div>
  );
};

/**
 * Wraps every finance page: back home when the finance service is off, a note when no company is
 * active or the read permission is missing. Children may call `useFinance()`.
 */
export const FinanceGate: React.FC<Props> = (props) =>
  svc.financeEnabled ? <Inner {...props} /> : <Navigate to="/" replace />;
