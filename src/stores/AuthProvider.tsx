import React, { useEffect } from "react";
import { initAuth } from "./authStore";

/** Starts the Supabase session sync for the auth store. Renders its children unchanged. */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  useEffect(() => initAuth(), []);
  return <>{children}</>;
};
