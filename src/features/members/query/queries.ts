import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import type { UserRole } from "@/types";
import * as usersApi from "./users";

export function useAuthorizedUsers() {
  return useQuery({
    queryKey: ["authorizedUsers"],
    queryFn: usersApi.getAuthorizedUsers,
    // A refusal (not a member, not deployed) does not change by asking again.
    retry: false,
  });
}

export function useInviteUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ email, role, name }: { email: string; role?: UserRole; name?: string }) =>
      usersApi.inviteUser(email, role, name),
    onSuccess: (result) => {
      if (!result.error) {
        queryClient.invalidateQueries({ queryKey: ["authorizedUsers"] });
      }
    },
  });
}

export function useAcceptInvitation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (tokenOrEmail: string) => usersApi.acceptInvitation(tokenOrEmail),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["authorizedUsers"] });
    },
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      changes,
    }: {
      id: string;
      changes: Parameters<typeof usersApi.updateUser>[1];
    }) => usersApi.updateUser(id, changes),
    onSuccess: (result) => {
      if (!result.error) {
        queryClient.invalidateQueries({ queryKey: ["authorizedUsers"] });
      }
    },
  });
}

export function useRemoveUser() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userIdOrEmail: string) => usersApi.removeUser(userIdOrEmail),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["authorizedUsers"] });
    },
  });
}

export function useResendInvitation() {
  return useMutation({
    mutationFn: (userIdOrEmail: string) => usersApi.resendInvitation(userIdOrEmail),
  });
}
