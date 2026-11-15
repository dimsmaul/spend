import React from "react";
import { Navigate } from "react-router-dom";
import { useSetupPage } from "../hooks/use-setup-page";
import { SetupForm } from "../components/setup-form";

export const SetupPage: React.FC = () => {
  const page = useSetupPage();

  if (page.redirectTo) {
    return <Navigate to={page.redirectTo} replace />;
  }

  return <SetupForm page={page} />;
};

export default SetupPage;
