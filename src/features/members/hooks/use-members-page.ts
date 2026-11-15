import { useMemo, useState } from "react";
import { useI18n } from "@/i18n";
import { usePagination, DEFAULT_PAGE_SIZE } from "@/hooks/use-pagination";
import { useAuthorizedUsers } from "../query/queries";
import type { StatusFilter } from "../types";

export function useMembersPage() {
  const { formatDate: formatLocaleDate } = useI18n();
  const { data: users = [], isLoading, refetch, isFetching } = useAuthorizedUsers();
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");

  const totalCount = users.length;
  const activeCount = users.filter((u) => u.status === "active").length;
  const invitedCount = users.filter((u) => u.status === "invited").length;

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q);

      const matchesStatus =
        statusFilter === "ALL" || u.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [users, searchQuery, statusFilter]);

  const pagination = usePagination(filteredUsers, DEFAULT_PAGE_SIZE, `${searchQuery}|${statusFilter}`);

  const formatDate = (dateString?: string): string => {
    if (!dateString) return "-";
    return formatLocaleDate(dateString);
  };

  return {
    pagination,
    isLoading,
    isFetching,
    refetch,
    isInviteDialogOpen,
    setIsInviteDialogOpen,
    searchQuery,
    setSearchQuery,
    statusFilter,
    setStatusFilter,
    totalCount,
    activeCount,
    invitedCount,
    filteredUsers,
    formatDate,
  };
}
