import React from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/i18n/useI18n";
import { useErrorText } from "../hooks/use-error-text";
import { useCreateTenant } from "../query/queries";
import { useActiveTenantStore } from "../store";
import { TenantProfileForm } from "./tenant-profile-form";

export const CreateTenantDialog: React.FC<{ open: boolean; onOpenChange: (open: boolean) => void }> = ({
  open,
  onOpenChange,
}) => {
  const { t } = useI18n();
  const errorText = useErrorText();
  const create = useCreateTenant();
  const setActive = useActiveTenantStore((s) => s.setActive);

  const close = (next: boolean) => {
    if (!next) create.reset();
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t("tenant.createTitle")}</DialogTitle>
          <DialogDescription>{t("tenant.createDesc")}</DialogDescription>
        </DialogHeader>
        <TenantProfileForm
          idPrefix="create-tenant"
          submitLabel={t("tenant.createSubmit")}
          pending={create.isPending}
          error={create.error ? errorText(create.error) : null}
          onCancel={() => close(false)}
          onSubmit={(values) =>
            create.mutate(values, {
              onSuccess: (tenant) => {
                setActive(tenant.id);
                close(false);
              },
            })
          }
        />
      </DialogContent>
    </Dialog>
  );
};
