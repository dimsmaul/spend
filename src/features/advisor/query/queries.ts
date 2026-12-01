import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import * as advisorApi from "./advisor";

/**
 * Which chat is open: `undefined` follows the newest one, `null` is a new chat that is only stored
 * once it has an answer, and a string is a chosen past chat.
 */
export type SessionChoice = string | null | undefined;

// Words, not the raw choice: a query key treats `undefined` and `null` as the same.
export const messagesKey = (choice: SessionChoice) => [
  "advisorMessages",
  choice === undefined ? "latest" : (choice ?? "new"),
];

export const messagesQuery = (choice: SessionChoice) => ({
  queryKey: messagesKey(choice),
  queryFn: () => (choice === null ? Promise.resolve([]) : advisorApi.fetchAdvisorMessages(choice)),
});

export function useAdvisorMessages(choice?: SessionChoice) {
  return useQuery(messagesQuery(choice));
}

export function useAdvisorSessions(enabled: boolean) {
  return useQuery({ queryKey: ["advisorSessions"], queryFn: advisorApi.fetchAdvisorSessions, enabled, staleTime: 0 });
}

export function useSendAdvisorMessage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: advisorApi.saveAdvisorMessage,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["advisorMessages"] });
      queryClient.invalidateQueries({ queryKey: ["advisorSessions"] });
    },
  });
}
