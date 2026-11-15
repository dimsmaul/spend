import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as cutoffApi from "./cutoff";
import { DEFAULT_CUTOFF, periodOf, todayLocal } from "./cutoff-math";

export function useCutoff() {
  return useQuery({
    queryKey: ["cutoff"],
    queryFn: cutoffApi.fetchCutoff,
  });
}

export function useSaveCutoff() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cutoffApi.saveCutoff,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cutoff"] });
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget"] });
    },
  });
}

/** The period (YYYY-MM) that today falls in, following the saved cut-off. */
export function useCurrentPeriod(): string {
  const { data } = useCutoff();
  return periodOf(todayLocal(), data ?? DEFAULT_CUTOFF);
}
