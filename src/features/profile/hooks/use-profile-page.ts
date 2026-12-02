import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuthorizedUsers } from "@/features/members";
import { useAuth } from "@/stores/authStore";
import { useProfile } from "../query/queries";

export function useProfilePage() {
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { data: profile } = useProfile();

  const [name, setName] = useState(user?.user_metadata?.name || profile?.name || "");
  const [email] = useState(user?.email || profile?.email || "");
  const [isInviteDialogOpen, setIsInviteDialogOpen] = useState(false);

  const { data: authorizedUsers = [] } = useAuthorizedUsers();
  const totalMembers = authorizedUsers.length;
  const activeMembers = authorizedUsers.filter((u) => u.status === "active").length;
  const invitedMembers = authorizedUsers.filter((u) => u.status === "invited").length;

  return {
    user,
    signOut,
    name,
    setName,
    email,
    isInviteDialogOpen,
    setIsInviteDialogOpen,
    totalMembers,
    activeMembers,
    invitedMembers,
    goToMembers: () => navigate("/members"),
    goToLogin: () => navigate("/login"),
  };
}
