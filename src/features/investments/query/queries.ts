import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as investApi from "./investments";

export function useHoldings() {
  return useQuery({
    queryKey: ["holdings"],
    queryFn: investApi.fetchHoldings,
  });
}

export function useCreateHolding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: investApi.createHolding,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["holdings"] });
    },
  });
}

export function useDeleteHolding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: investApi.deleteHolding,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["holdings"] });
    },
  });
}
