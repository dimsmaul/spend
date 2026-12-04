import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as categoriesApi from "./categories";
import * as rulesApi from "./rules";
import type { CategoryRule } from "../rules";

export function useCategories() {
  return useQuery({
    queryKey: ["categories"],
    queryFn: categoriesApi.fetchCategories,
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: categoriesApi.createCategory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
  });
}

export function useCategoryRules() {
  return useQuery({
    queryKey: ["category-rules"],
    queryFn: rulesApi.fetchCategoryRules,
  });
}

/** Add / edit / delete / move a rule; the list is read again afterwards. */
export function useCategoryRuleMutations() {
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["category-rules"] });
  return {
    create: useMutation({ mutationFn: rulesApi.createCategoryRule, onSuccess: refresh }),
    update: useMutation({
      mutationFn: (v: { id: string; categoryId: string; pattern: string }) =>
        rulesApi.updateCategoryRule(v.id, v),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: rulesApi.deleteCategoryRule, onSuccess: refresh }),
    move: useMutation({
      mutationFn: (v: { rules: CategoryRule[]; id: string; direction: -1 | 1 }) =>
        rulesApi.moveCategoryRule(v.rules, v.id, v.direction),
      onSuccess: refresh,
    }),
  };
}
