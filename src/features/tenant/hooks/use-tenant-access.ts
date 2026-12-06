import { useEffect } from "react";
import * as svc from "@/lib/services";
import { useMe } from "../query/queries";
import { useActiveTenantStore } from "../store";

/**
 * Who the user is in the active company. `active` is null for Personal, and `can()` is then
 * always false. A stored company the user no longer belongs to is dropped once /me has loaded.
 */
export function useTenantAccess() {
  const me = useMe();
  const activeId = useActiveTenantStore((s) => s.activeId);
  const setActive = useActiveTenantStore((s) => s.setActive);

  const tenants = me.data?.tenants ?? [];
  const active = tenants.find((x) => x.id === activeId) ?? null;
  const permissions = active?.permissions ?? [];

  useEffect(() => {
    if (me.data && activeId && !active) setActive(null);
  }, [me.data, activeId, active, setActive]);

  return {
    enabled: svc.tenantEnabled,
    tenants,
    active,
    permissions,
    can: (permission: string) => permissions.includes(permission),
    invitations: me.data?.invitations ?? [],
    setActive,
    isLoading: svc.tenantEnabled && me.isLoading,
  };
}
