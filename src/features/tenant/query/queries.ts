import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as svc from "@/lib/services";
import { useAuthStore } from "@/stores/authStore";
import type { TenantProfile } from "../types";
import * as api from "./api";

export const tenantKeys = {
  me: (userId?: string) => ["tenant", "me", userId] as const,
  permissions: ["tenant", "permissions"] as const,
  tenant: (id: string) => ["tenant", id] as const,
  members: (id: string) => ["tenant", id, "members"] as const,
  invitations: (id: string) => ["tenant", id, "invitations"] as const,
  roles: (id: string) => ["tenant", id, "roles"] as const,
};

/** The signed-in user's companies, role per company and pending invitations. */
export function useMe() {
  const userId = useAuthStore((s) => s.user?.id);
  return useQuery({
    queryKey: tenantKeys.me(userId),
    queryFn: api.getMe,
    enabled: svc.tenantEnabled && !!userId,
  });
}

export function usePermissionCatalogue() {
  return useQuery({
    queryKey: tenantKeys.permissions,
    queryFn: api.getPermissions,
    enabled: svc.tenantEnabled,
    staleTime: Infinity,
  });
}

export function useTenant(id: string | null) {
  return useQuery({ queryKey: tenantKeys.tenant(id ?? ""), queryFn: () => api.getTenant(id!), enabled: !!id });
}

export function useMembers(id: string | null, enabled = true) {
  return useQuery({
    queryKey: tenantKeys.members(id ?? ""),
    queryFn: () => api.listMembers(id!),
    enabled: !!id && enabled,
  });
}

export function useInvitations(id: string | null, enabled = true) {
  return useQuery({
    queryKey: tenantKeys.invitations(id ?? ""),
    queryFn: () => api.listInvitations(id!),
    enabled: !!id && enabled,
  });
}

export function useRoles(id: string | null, enabled = true) {
  return useQuery({
    queryKey: tenantKeys.roles(id ?? ""),
    queryFn: () => api.listRoles(id!),
    enabled: !!id && enabled,
  });
}

/** A mutation that refetches the given keys when it succeeds. */
function useInvalidating<V, R>(fn: (v: V) => Promise<R>, keys: (v: V, r: R) => readonly (readonly unknown[])[]) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    // returned so callers' own onSuccess runs after the refetch (a new company is in /me by then)
    onSuccess: (r, v) => Promise.all(keys(v, r).map((queryKey) => qc.invalidateQueries({ queryKey }))),
  });
}

const ME = ["tenant", "me"] as const;

export const useCreateTenant = () => useInvalidating((b: TenantProfile) => api.createTenant(b), () => [ME]);

export const useUpdateTenant = (id: string) =>
  useInvalidating((b: TenantProfile) => api.updateTenant(id, b), () => [ME, tenantKeys.tenant(id)]);

export const useUpdateMember = (id: string) =>
  useInvalidating(
    (v: { userId: string; roleId: string }) => api.updateMember(id, v.userId, v.roleId),
    () => [tenantKeys.members(id), tenantKeys.roles(id), ME],
  );

export const useRemoveMember = (id: string) =>
  useInvalidating(
    (userId: string) => api.removeMember(id, userId),
    () => [tenantKeys.members(id), tenantKeys.roles(id), ME],
  );

export const useCreateInvitation = (id: string) =>
  useInvalidating((b: { email: string; role_id: string }) => api.createInvitation(id, b), () => [
    tenantKeys.invitations(id),
  ]);

export const useRevokeInvitation = (id: string) =>
  useInvalidating((invId: string) => api.revokeInvitation(id, invId), () => [tenantKeys.invitations(id)]);

export const useAcceptInvitation = () => useInvalidating((invId: string) => api.acceptInvitation(invId), () => [ME]);

export const useDeclineInvitation = () => useInvalidating((invId: string) => api.declineInvitation(invId), () => [ME]);

export const useCreateRole = (id: string) =>
  useInvalidating((b: { name: string; permissions: string[] }) => api.createRole(id, b), () => [
    tenantKeys.roles(id),
  ]);

export const useUpdateRole = (id: string) =>
  useInvalidating(
    (v: { roleId: string; name?: string; permissions?: string[] }) =>
      api.updateRole(id, v.roleId, { name: v.name, permissions: v.permissions }),
    () => [tenantKeys.roles(id), tenantKeys.members(id), ME],
  );

export const useDeleteRole = (id: string) =>
  useInvalidating((roleId: string) => api.deleteRole(id, roleId), () => [tenantKeys.roles(id)]);
