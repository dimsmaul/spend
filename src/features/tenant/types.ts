export interface RoleRef {
  id: string;
  name: string;
  is_system: boolean;
}

export interface TenantProfile {
  name: string;
  legal_name?: string | null;
  npwp?: string | null;
  address?: string | null;
  is_pkp?: boolean;
}

export interface Tenant extends TenantProfile {
  id: string;
  created_at?: string;
  updated_at?: string;
}

export interface MyTenant {
  id: string;
  name: string;
  role: RoleRef;
  permissions: string[];
}

export interface MyInvitation {
  id: string;
  tenant_id: string;
  tenant_name: string;
  role_name: string;
  created_at: string;
}

export interface Me {
  user: { id: string; email: string };
  tenants: MyTenant[];
  invitations: MyInvitation[];
}

export interface PermissionDef {
  key: string;
  group: "tenant" | "finance";
}

export interface Member {
  user_id: string;
  email: string;
  role: RoleRef;
  created_at: string;
}

export interface Invitation {
  id: string;
  tenant_id?: string;
  email: string;
  role_id: string;
  status?: string;
  created_at: string;
}

export interface Role extends RoleRef {
  permissions: string[];
  member_count: number;
}

export interface List<T> {
  items: T[];
  total?: number;
}
