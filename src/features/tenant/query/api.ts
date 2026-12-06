import * as svc from "@/lib/services";
import type { Invitation, List, Me, Member, PermissionDef, Role, Tenant, TenantProfile } from "../types";

// base is read per call so the URL can change in tests
const call = <T>(path: string, init?: svc.ServiceInit) => svc.serviceFetch<T>(svc.tenantUrl, "tenant", path, init);
const t = (id: string) => `/tenants/${encodeURIComponent(id)}`;

export const getPermissions = () => call<List<PermissionDef>>("/permissions");
export const getMe = () => call<Me>("/me");
export const createTenant = (body: TenantProfile) => call<Tenant>("/tenants", { method: "POST", body });
export const getTenant = (id: string) => call<Tenant>(t(id));
export const updateTenant = (id: string, body: TenantProfile) =>
  call<Tenant>(t(id), { method: "PATCH", body });

export const listMembers = (id: string) => call<List<Member>>(`${t(id)}/members`);
export const updateMember = (id: string, userId: string, roleId: string) =>
  call<Member>(`${t(id)}/members/${encodeURIComponent(userId)}`, { method: "PATCH", body: { role_id: roleId } });
export const removeMember = (id: string, userId: string) =>
  call<{ ok: true }>(`${t(id)}/members/${encodeURIComponent(userId)}`, { method: "DELETE" });

export const listInvitations = (id: string) => call<List<Invitation>>(`${t(id)}/invitations`);
export const createInvitation = (id: string, body: { email: string; role_id: string }) =>
  call<Invitation>(`${t(id)}/invitations`, { method: "POST", body });
export const revokeInvitation = (id: string, invId: string) =>
  call<{ ok: true }>(`${t(id)}/invitations/${encodeURIComponent(invId)}`, { method: "DELETE" });
export const acceptInvitation = (invId: string) =>
  call<{ tenant_id: string }>(`/invitations/${encodeURIComponent(invId)}/accept`, { method: "POST" });
export const declineInvitation = (invId: string) =>
  call<{ ok: true }>(`/invitations/${encodeURIComponent(invId)}/decline`, { method: "POST" });

export const listRoles = (id: string) => call<List<Role>>(`${t(id)}/roles`);
export const createRole = (id: string, body: { name: string; permissions: string[] }) =>
  call<Role>(`${t(id)}/roles`, { method: "POST", body });
export const updateRole = (id: string, roleId: string, body: { name?: string; permissions?: string[] }) =>
  call<Role>(`${t(id)}/roles/${encodeURIComponent(roleId)}`, { method: "PATCH", body });
export const deleteRole = (id: string, roleId: string) =>
  call<{ ok: true }>(`${t(id)}/roles/${encodeURIComponent(roleId)}`, { method: "DELETE" });
