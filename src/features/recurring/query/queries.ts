import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as recurringApi from "./recurring";

export function useRecurringRules() {
  return useQuery({
    queryKey: ["recurring"],
    queryFn: recurringApi.fetchRecurringRules,
  });
}

export function useCreateRecurring() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recurringApi.createRecurringRule,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
}

export function useUpdateRecurring() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, rule }: { id: string; rule: Parameters<typeof recurringApi.updateRecurringRule>[1] }) =>
      recurringApi.updateRecurringRule(id, rule),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
}

export function useToggleRecurring() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, isPaused }: { id: string; isPaused: boolean }) =>
      recurringApi.togglePauseRecurringRule(id, isPaused),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
}

export function useDeleteRecurring() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: recurringApi.deleteRecurringRule,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["recurring"] });
    },
  });
}
