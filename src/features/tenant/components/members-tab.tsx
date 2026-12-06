import React, { useState } from "react";
import { AlertCircle, LogOut, Mail, Trash2, UserPlus } from "lucide-react";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useConfirm } from "@/components/confirm-provider";
import { useAuthStore } from "@/stores/authStore";
import { useI18n } from "@/i18n/useI18n";
import { useErrorText } from "../hooks/use-error-text";
import { useTenantAccess } from "../hooks/use-tenant-access";
import {
  useCreateInvitation,
  useInvitations,
  useMembers,
  useRemoveMember,
  useRevokeInvitation,
  useRoles,
  useUpdateMember,
} from "../query/queries";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const MembersTab: React.FC<{ tenantId: string }> = ({ tenantId }) => {
  const { t, formatDate } = useI18n();
  const errorText = useErrorText();
  const confirm = useConfirm();
  const myId = useAuthStore((s) => s.user?.id);
  const { active, can } = useTenantAccess();
  const canManage = can("tenant.members.manage");
  // Only an Owner can hand out the Owner role or touch an Owner (the service enforces it too).
  const iAmOwner = !!active?.role.is_system;

  const members = useMembers(tenantId, can("tenant.members.read"));
  const roles = useRoles(tenantId, can("tenant.members.read") || can("tenant.roles.manage"));
  const invitations = useInvitations(tenantId, canManage);
  const updateMember = useUpdateMember(tenantId);
  const removeMember = useRemoveMember(tenantId);
  const invite = useCreateInvitation(tenantId);
  const revoke = useRevokeInvitation(tenantId);

  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const assignable = (roles.data?.items ?? []).filter((r) => iAmOwner || !r.is_system);
  const inviteRole = roleId || assignable.find((r) => !r.is_system)?.id || assignable[0]?.id || "";
  const roleNames = Object.fromEntries((roles.data?.items ?? []).map((r) => [r.id, r.name]));

  const error = updateMember.error ?? removeMember.error ?? invite.error ?? revoke.error ?? members.error;

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="destructive" className="border-destructive/20 bg-destructive/10 p-2.5 text-xs">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorText(error)}</span>
        </Alert>
      )}

      {canManage && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{t("tenant.inviteTitle")}</CardTitle>
            <CardDescription className="text-xs">{t("tenant.inviteDesc")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form
              className="flex flex-col gap-2 sm:flex-row"
              onSubmit={(e) => {
                e.preventDefault();
                const value = email.trim().toLowerCase();
                if (!EMAIL.test(value) || !inviteRole) return;
                invite.mutate({ email: value, role_id: inviteRole }, { onSuccess: () => setEmail("") });
              }}
            >
              <Input
                type="email"
                aria-label={t("tenant.inviteEmail")}
                placeholder={t("tenant.inviteEmail")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="sm:flex-1"
              />
              <Select value={inviteRole} onValueChange={(v) => v && setRoleId(v)}>
                <SelectTrigger aria-label={t("tenant.colRole")} className="sm:w-48">
                  <SelectValue placeholder={t("tenant.colRole")} />
                </SelectTrigger>
                <SelectContent>
                  {assignable.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="submit"
                size="sm"
                className="gap-1.5 self-start sm:self-auto"
                disabled={invite.isPending || !EMAIL.test(email.trim()) || !inviteRole}
              >
                <UserPlus className="h-4 w-4" />
                {t("tenant.inviteSend")}
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">{t("tenant.membersTitle")}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y">
          {members.isLoading && <p className="py-2 text-sm text-muted-foreground">{t("common.loading")}</p>}
          {(members.data?.items ?? []).map((m) => {
            const isMe = m.user_id === myId;
            const editable = canManage && (iAmOwner || !m.role.is_system);
            return (
              <div
                key={m.user_id}
                data-testid={`member-${m.user_id}`}
                className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">
                    {m.email} {isMe && <span className="text-xs text-muted-foreground">({t("tenant.you")})</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {t("tenant.joined", { date: formatDate(m.created_at) })}
                  </p>
                </div>
                {editable ? (
                  <Select
                    value={m.role.id}
                    onValueChange={(v) => v && v !== m.role.id && updateMember.mutate({ userId: m.user_id, roleId: v })}
                  >
                    <SelectTrigger aria-label={t("tenant.colRole")} className="sm:w-44">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {/* the member's current role stays listed, even if it is not assignable */}
                      {(roles.data?.items ?? [])
                        .filter((r) => r.id === m.role.id || iAmOwner || !r.is_system)
                        .map((r) => (
                          <SelectItem key={r.id} value={r.id}>
                            {r.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Badge variant="secondary">{m.role.name}</Badge>
                )}
                {(editable || isMe) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="gap-1.5 text-destructive hover:text-destructive"
                    data-testid={`remove-member-${m.user_id}`}
                    disabled={removeMember.isPending}
                    onClick={async () => {
                      const message = isMe ? t("tenant.confirmLeave") : t("tenant.confirmRemove", { email: m.email });
                      if (await confirm(message, { confirmLabel: isMe ? t("tenant.leave") : t("tenant.remove") })) {
                        removeMember.mutate(m.user_id);
                      }
                    }}
                  >
                    {isMe ? <LogOut className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
                    {isMe ? t("tenant.leave") : t("tenant.remove")}
                  </Button>
                )}
              </div>
            );
          })}
        </CardContent>
      </Card>

      {canManage && (invitations.data?.items.length ?? 0) > 0 && (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">{t("tenant.pendingTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="divide-y">
            {invitations.data!.items.map((inv) => (
              <div key={inv.id} data-testid={`pending-${inv.id}`} className="flex items-center gap-2 py-3">
                <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{inv.email}</p>
                  <p className="text-xs text-muted-foreground">{roleNames[inv.role_id] ?? ""}</p>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={revoke.isPending}
                  onClick={() => revoke.mutate(inv.id)}
                >
                  {t("tenant.revoke")}
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      )}
    </div>
  );
};
