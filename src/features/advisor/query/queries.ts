import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as advisorApi from "./advisor";

export function useAdvisorMessages(sessionId?: string) {
  return useQuery({
    queryKey: ["advisorMessages", sessionId],
    queryFn: () => advisorApi.fetchAdvisorMessages(sessionId),
  });
}

export function useSendAdvisorMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: advisorApi.saveAdvisorMessage,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["advisorMessages"] });
    },
  });
}
