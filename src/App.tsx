import React from "react";
import { BrowserRouter, useRoutes } from "react-router-dom";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/lib/queryClient";
import { AppLayout } from "@/components/layout/AppLayout";
import { ConfirmProvider } from "@/components/confirm-provider";
import { RecurringAutoRunner } from "@/features/recurring";
import { CurrencySync } from "@/features/currency";
import { routes } from "./routes";
import { AuthProvider } from "@/stores/AuthProvider";

export function AppRoutes() {
  return useRoutes(routes);
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <ConfirmProvider>
            <AppLayout>
              <AppRoutes />
            </AppLayout>
          </ConfirmProvider>
          <RecurringAutoRunner />
          <CurrencySync />
        </AuthProvider>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
