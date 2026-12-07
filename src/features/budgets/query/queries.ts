import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as budgetsApi from "./budgets";
import type { Budget } from "../types";

export function useBudgets(period?: string) {
  return useQuery({
    queryKey: ["budgets", period],
    queryFn: () => budgetsApi.fetchBudgets(period),
  });
}

export function useUpdateBudgetTarget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, targetAmount }: { id: string; targetAmount: number }) =>
      budgetsApi.updateBudgetTarget(id, targetAmount),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
    },
  });
}

export function useCreateBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: budgetsApi.createBudget,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
    },
  });
}

export function useRenameCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, name }: { id: string; name: string }) => budgetsApi.renameCategoryAndRecalc(id, name),
    // The name shows up almost everywhere: transactions, budgets, recurring, inbox, rules.
    onSettled: () => queryClient.invalidateQueries(),
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: budgetsApi.deleteCategoryAndRecalc,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["category-rules"] }); // its rules are deleted with it
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget"] });
    },
  });
}

export function useBudget(id?: string) {
  return useQuery({
    queryKey: ["budget", id],
    queryFn: () => (id ? budgetsApi.fetchBudgetById(id) : null),
    enabled: !!id,
  });
}

export function useUpdateBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      budget,
    }: {
      id: string;
      budget: Partial<Pick<Budget, "category" | "target_amount" | "period" | "color" | "category_ids">>;
    }) => budgetsApi.updateBudget(id, budget),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget"] });
    },
  });
}

export function useDeleteBudget() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: budgetsApi.deleteBudget,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["budgets"] });
      queryClient.invalidateQueries({ queryKey: ["budget"] });
    },
  });
}
