import { useEffect, useMemo, useState } from "react";
import { useForm, useFieldArray, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useI18n } from "@/i18n/useI18n";
import { useSingleFlight } from "@/hooks/use-single-flight";
import { useCutoff, useSaveCutoff } from "../query/queries";
import { DEFAULT_CUTOFF, periodEnd, periodOf, periodStart, todayLocal } from "../query/cutoff-math";
import { makeCutoffSchema, type CutoffValues } from "../validation/cutoff-schemas";
import type { CutoffConfig } from "../types";

const toValues = (c: CutoffConfig): CutoffValues => ({
  mode: c.mode,
  day: String(c.day),
  starts: Object.entries(c.starts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, date]) => ({ period, date })),
});

const toConfig = (v: CutoffValues): CutoffConfig => ({
  mode: v.mode,
  day: Number(v.day),
  starts: Object.fromEntries(v.starts.map((s) => [s.period, s.date])),
});

export function useCutoffForm() {
  const { t, formatDate } = useI18n();
  const { data: saved, isLoading } = useCutoff();
  const saveMutation = useSaveCutoff();
  const schema = useMemo(() => makeCutoffSchema(t), [t]);
  const run = useSingleFlight();

  const [error, setError] = useState<string | null>(null);
  const [justSaved, setJustSaved] = useState(false);

  const form = useForm<CutoffValues>({
    resolver: zodResolver(schema),
    defaultValues: toValues(DEFAULT_CUTOFF),
  });
  const starts = useFieldArray({ control: form.control, name: "starts" });

  useEffect(() => {
    if (saved) form.reset(toValues(saved));
  }, [saved, form]);

  // live preview of the period that today falls in, for the values being edited
  const values = useWatch({ control: form.control });
  const preview = useMemo(() => {
    const day = Number(values.day);
    const cfg: CutoffConfig = {
      mode: values.mode ?? "FIXED_DAY",
      day: Number.isInteger(day) && day >= 1 && day <= 31 ? day : 1,
      starts: Object.fromEntries(
        (values.starts ?? []).filter((s) => s?.period && s?.date).map((s) => [s!.period!, s!.date!])
      ),
    };
    const period = periodOf(todayLocal(), cfg);
    return { period, start: formatDate(periodStart(period, cfg)), end: formatDate(periodEnd(period, cfg)) };
  }, [values, formatDate]);

  const onSubmit = (v: CutoffValues) =>
    run(async () => {
      setError(null);
      setJustSaved(false);
      try {
        await saveMutation.mutateAsync(toConfig(v));
      } catch (err) {
        setError(t(err instanceof Error ? err.message : "common.somethingWrong"));
        return;
      }
      setJustSaved(true);
    });

  return {
    form,
    starts,
    onSubmit,
    preview,
    error,
    justSaved,
    isLoading,
    isPending: saveMutation.isPending || form.formState.isSubmitting,
  };
}
