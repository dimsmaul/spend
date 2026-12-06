import React, { useState } from "react";
import { AlertCircle, Loader2, Lock, Plus, Trash2 } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConfirm } from "@/components/confirm-provider";
import { useI18n } from "@/i18n/useI18n";
import { useErrorText } from "../hooks/use-error-text";
import { useTenantAccess } from "../hooks/use-tenant-access";
import {
  useCreateRole,
  useDeleteRole,
  usePermissionCatalogue,
  useRoles,
  useUpdateRole,
} from "../query/queries";
import type { PermissionDef, Role } from "../types";

const GROUPS: PermissionDef["group"][] = ["tenant", "finance"];

/** Permission checkboxes grouped by tenant / finance. `locked` shows them all checked and unchangeable. */
export const PermissionMatrix: React.FC<{
  catalogue: PermissionDef[];
  value: string[];
  onChange: (next: string[]) => void;
  readOnly?: boolean;
  locked?: boolean;
}> = ({ catalogue, value, onChange, readOnly, locked }) => {
  const { t } = useI18n();
  const label = (key: string) => {
    const i18nKey = `tenant.perm.${key.replace(/\./g, "_")}`;
    const text = t(i18nKey);
    return text === i18nKey ? key : text;
  };
  const toggle = (key: string, on: boolean) => onChange(on ? [...value, key] : value.filter((k) => k !== key));

  return (
    <div className="space-y-4" data-testid="permission-matrix">
      {GROUPS.map((group) => {
        const items = catalogue.filter((p) => p.group === group);
        if (items.length === 0) return null;
        return (
          <fieldset key={group} className="space-y-2">
            <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t(`tenant.group_${group}`)}
            </legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {items.map((p) => (
                <Label key={p.key} className="flex items-start gap-2 text-sm font-normal">
                  <Checkbox
                    data-testid={`perm-${p.key}`}
                    aria-label={p.key}
                    checked={locked || value.includes(p.key)}
                    disabled={locked || readOnly}
                    onCheckedChange={(v) => toggle(p.key, !!v)}
                    className="mt-0.5"
                  />
                  <span className="flex flex-col">
                    <span>{label(p.key)}</span>
                    <span className="font-mono text-[10px] text-muted-foreground">{p.key}</span>
                  </span>
                </Label>
              ))}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
};

const RoleEditor: React.FC<{
  tenantId: string;
  role: Role;
  catalogue: PermissionDef[];
  canManage: boolean;
  onDeleted: () => void;
}> = ({ tenantId, role, catalogue, canManage, onDeleted }) => {
  const { t } = useI18n();
  const errorText = useErrorText();
  const confirm = useConfirm();
  const update = useUpdateRole(tenantId);
  const remove = useDeleteRole(tenantId);
  const [name, setName] = useState(role.name);
  const [perms, setPerms] = useState(role.permissions);
  const readOnly = !canManage || role.is_system;
  const dirty = name.trim() !== role.name || [...perms].sort().join() !== [...role.permissions].sort().join();
  const error = update.error ?? remove.error;

  return (
    <Card data-testid="role-editor">
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          {role.is_system && <Lock className="h-4 w-4 text-muted-foreground" />}
          {role.name}
        </CardTitle>
        <CardDescription className="text-xs">
          {role.is_system ? t("tenant.ownerLocked") : t("tenant.rolesEditDesc")}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Label className="flex flex-col items-start gap-1.5 text-xs text-muted-foreground">
          {t("tenant.roleName")}
          <Input value={name} onChange={(e) => setName(e.target.value)} disabled={readOnly} />
        </Label>

        <PermissionMatrix
          catalogue={catalogue}
          value={perms}
          onChange={setPerms}
          readOnly={readOnly}
          locked={role.is_system}
        />

        {error && (
          <Alert variant="destructive" className="border-destructive/20 bg-destructive/10 p-2.5 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{errorText(error)}</span>
          </Alert>
        )}

        {!readOnly && (
          <div className="flex justify-between gap-2">
            <Button
              variant="ghost"
              size="sm"
              className="gap-1.5 text-destructive hover:text-destructive"
              data-testid="delete-role"
              disabled={remove.isPending || role.member_count > 0}
              onClick={async () => {
                if (await confirm(t("tenant.confirmDeleteRole", { name: role.name }))) {
                  remove.mutate(role.id, { onSuccess: onDeleted });
                }
              }}
              title={role.member_count > 0 ? t("tenant.errors.role_in_use") : undefined}
            >
              <Trash2 className="h-4 w-4" />
              {t("common.delete")}
            </Button>
            <Button
              size="sm"
              className="gap-1.5"
              data-testid="save-role"
              disabled={!dirty || !name.trim() || update.isPending}
              onClick={() => update.mutate({ roleId: role.id, name: name.trim(), permissions: perms })}
            >
              {update.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("common.save")}
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export const RolesTab: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const { t } = useI18n();
  const errorText = useErrorText();
  const { can } = useTenantAccess();
  const canManage = can("tenant.roles.manage");
  const roles = useRoles(tenantId);
  const catalogue = usePermissionCatalogue();
  const create = useCreateRole(tenantId);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");

  const items = roles.data?.items ?? [];
  const selected = items.find((r) => r.id === selectedId) ?? items[0];

  return (
    <div className="grid gap-4 md:grid-cols-[16rem_1fr]">
      <Card className="self-start">
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("tenant.rolesTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {roles.error && <p className="text-xs text-destructive">{errorText(roles.error)}</p>}
          <ul className="space-y-1">
            {items.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  data-testid={`role-${r.id}`}
                  aria-current={selected?.id === r.id}
                  onClick={() => setSelectedId(r.id)}
                  className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted ${
                    selected?.id === r.id ? "bg-muted font-medium" : ""
                  }`}
                >
                  {r.is_system && <Lock className="h-3.5 w-3.5 text-muted-foreground" />}
                  <span className="flex-1 truncate">{r.name}</span>
                  <span className="text-xs text-muted-foreground">{t("tenant.memberCount", { count: r.member_count })}</span>
                </button>
              </li>
            ))}
          </ul>
          {canManage && (
            <form
              className="space-y-2 border-t pt-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!newName.trim()) return;
                create.mutate(
                  { name: newName.trim(), permissions: [] },
                  {
                    onSuccess: (role) => {
                      setNewName("");
                      setSelectedId(role.id);
                    },
                  },
                );
              }}
            >
              <Input
                aria-label={t("tenant.newRole")}
                placeholder={t("tenant.newRole")}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <Button type="submit" size="sm" className="w-full gap-1.5" disabled={!newName.trim() || create.isPending}>
                <Plus className="h-4 w-4" />
                {t("tenant.createRole")}
              </Button>
              {create.error && <p className="text-xs text-destructive">{errorText(create.error)}</p>}
            </form>
          )}
        </CardContent>
      </Card>

      {selected && (
        <RoleEditor
          // remount when another role is picked or the saved version changes
          key={`${selected.id}:${selected.name}:${selected.permissions.join()}`}
          tenantId={tenantId}
          role={selected}
          catalogue={catalogue.data?.items ?? []}
          canManage={canManage}
          onDeleted={() => setSelectedId(null)}
        />
      )}
    </div>
  );
};
