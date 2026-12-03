import React from "react";
import { Controller, useWatch } from "react-hook-form";
import { CalendarClock, Loader2, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DatePicker } from "@/components/ui/date-picker";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel, FieldSet, FieldLegend } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/i18n/useI18n";
import { useCutoffForm } from "../hooks/use-cutoff-form";

/** Settings card: which budget month a transaction date belongs to. */
export const CutoffCard: React.FC = () => {
  const { t } = useI18n();
  const state = useCutoffForm();
  const { form, starts, onSubmit, preview } = state;
  const mode = useWatch({ control: form.control, name: "mode" });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarClock className="h-4 w-4" /> {t("cutoff.title")}
        </CardTitle>
        <CardDescription>{t("cutoff.desc")}</CardDescription>
      </CardHeader>
      <CardContent>
        {state.isLoading ? (
          <div aria-busy="true" data-testid="list-skeleton" className="space-y-3">
            <Skeleton className="h-5 w-1/2" />
            <Skeleton className="h-9 w-full" />
            <Skeleton className="h-9 w-2/3" />
          </div>
        ) : (
          <form id="cutoff-form" onSubmit={form.handleSubmit(onSubmit)}>
            <FieldGroup className="gap-4">
              <Controller
                name="mode"
                control={form.control}
                render={({ field }) => (
                  <FieldSet>
                    <FieldLegend variant="label">{t("cutoff.modeLabel")}</FieldLegend>
                    <RadioGroup value={field.value} onValueChange={field.onChange} className="gap-3">
                      <Field orientation="horizontal">
                        <RadioGroupItem id="cutoff-mode-fixed" value="FIXED_DAY" />
                        <FieldLabel htmlFor="cutoff-mode-fixed" className="font-normal">
                          {t("cutoff.modeFixed")}
                        </FieldLabel>
                      </Field>
                      <Field orientation="horizontal">
                        <RadioGroupItem id="cutoff-mode-last-day" value="LAST_DAY" />
                        <FieldLabel htmlFor="cutoff-mode-last-day" className="font-normal">
                          {t("cutoff.modeLastDay")}
                        </FieldLabel>
                      </Field>
                      <Field orientation="horizontal">
                        <RadioGroupItem id="cutoff-mode-workday" value="LAST_WORKDAY" />
                        <FieldLabel htmlFor="cutoff-mode-workday" className="font-normal">
                          {t("cutoff.modeWorkday")}
                        </FieldLabel>
                      </Field>
                    </RadioGroup>
                  </FieldSet>
                )}
              />

              {mode === "FIXED_DAY" && (
                <Controller
                  name="day"
                  control={form.control}
                  render={({ field, fieldState }) => (
                    <Field data-invalid={fieldState.invalid} className="max-w-xs">
                      <FieldLabel htmlFor="cutoff-day">{t("cutoff.dayLabel")}</FieldLabel>
                      <Input
                        {...field}
                        id="cutoff-day"
                        type="number"
                        min="1"
                        max="31"
                        aria-invalid={fieldState.invalid}
                        autoComplete="off"
                      />
                      <FieldDescription>{t("cutoff.dayHint")}</FieldDescription>
                      {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                    </Field>
                  )}
                />
              )}

              <FieldSet>
                <FieldLegend variant="label">{t("cutoff.customTitle")}</FieldLegend>
                <FieldDescription>{t("cutoff.customDesc")}</FieldDescription>
                {starts.fields.map((item, index) => (
                  <div key={item.id} className="grid grid-cols-[1fr_1.4fr_auto] items-start gap-2">
                    <Controller
                      name={`starts.${index}.period`}
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid} className="gap-1">
                          <Input
                            {...field}
                            type="month"
                            aria-label={t("cutoff.customPeriod")}
                            aria-invalid={fieldState.invalid}
                          />
                          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                        </Field>
                      )}
                    />
                    <Controller
                      name={`starts.${index}.date`}
                      control={form.control}
                      render={({ field, fieldState }) => (
                        <Field data-invalid={fieldState.invalid} className="gap-1">
                          <DatePicker
                            value={field.value}
                            onChange={field.onChange}
                            placeholder={t("cutoff.customStart")}
                          />
                          {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
                        </Field>
                      )}
                    />
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() => starts.remove(index)}
                      aria-label={t("cutoff.customRemove")}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ))}
                <div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="gap-1.5"
                    onClick={() => starts.append({ period: "", date: "" })}
                  >
                    <Plus className="h-3.5 w-3.5" /> {t("cutoff.customAdd")}
                  </Button>
                </div>
              </FieldSet>

              <p className="text-sm text-muted-foreground" data-testid="cutoff-preview">
                {t("cutoff.preview", { period: preview.period, start: preview.start, end: preview.end })}
              </p>

              {state.error && (
                <p role="alert" className="text-xs text-destructive">
                  {state.error}
                </p>
              )}
              {state.justSaved && !state.error && <p className="text-xs text-emerald-600">{t("cutoff.saved")}</p>}

              <div>
                <Button type="submit" disabled={state.isPending}>
                  {state.isPending && <Loader2 className="h-4 w-4 animate-spin mr-1" />}
                  {t("cutoff.save")}
                </Button>
              </div>
            </FieldGroup>
          </form>
        )}
      </CardContent>
    </Card>
  );
};
