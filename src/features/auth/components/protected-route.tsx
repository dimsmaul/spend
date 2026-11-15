import React from "react";
import { Navigate, useLocation, Outlet } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/stores/authStore";

interface ProtectedRouteProps {
  children?: React.ReactNode;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({ children }) => {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div
        data-testid="auth-loading"
        className="flex min-h-[50vh] items-center justify-center"
      >
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  // Force bootstrap sessions to stay at /setup until permanent admin is created
  if (user?.user_metadata?.is_bootstrap && location.pathname !== "/setup") {
    return <Navigate to="/setup" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
};

export default ProtectedRoute;
