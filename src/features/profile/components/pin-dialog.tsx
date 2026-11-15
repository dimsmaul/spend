import React from "react";
import { Controller } from "react-hook-form";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Field, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";
import type { usePinForm } from "../hooks/use-pin-form";

interface PinDialogProps {
  state: ReturnType<typeof usePinForm>;
}

export const PinDialog: React.FC<PinDialogProps> = ({ state }) => {
  const { t } = useI18n();
  const { form, onSubmit } = state;

  return (
    <Dialog open={state.isOpen} onOpenChange={state.setOpen}>
      <DialogContent className="sm:max-w-xs">
        <DialogHeader>
          <DialogTitle>{t("profile.pinDialogTitle")}</DialogTitle>
        </DialogHeader>
        <form id="pin-form" onSubmit={form.handleSubmit(onSubmit)}>
          <FieldGroup className="gap-3 py-2 text-center">
            <p className="text-xs text-muted-foreground">{t("profile.pinDialogDesc")}</p>
            <Controller
              name="pin"
              control={form.control}
              render={({ field }) => (
                <Field>
                  <Input
                    {...field}
                    type="password"
                    maxLength={4}
                    placeholder="••••"
                    onChange={(e) => field.onChange(e.target.value.replace(/[^0-9]/g, ""))}
                    className="text-center text-2xl font-mono tracking-widest"
                  />
                </Field>
              )}
            />
            {state.error && (
              <p role="alert" className="text-xs text-destructive">
                {state.error}
              </p>
            )}
          </FieldGroup>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => state.setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" disabled={!state.canSubmit}>
              {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
              {t("profile.savePin")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
