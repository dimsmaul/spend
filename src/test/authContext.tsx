import React, { useRef } from "react";
import { useAuthStore, type AuthContextType } from "@/stores/authStore";

export type { AuthContextType };

/**
 * Test helper: keeps the old `<AuthContext.Provider value={...}>` call sites working by writing
 * the given value into the global auth store before children render (only when something changed).
 */
export const AuthContext = {
  Provider: ({ value, children }: { value: AuthContextType; children?: React.ReactNode }) => {
    const last = useRef<AuthContextType | null>(null);
    if (last.current !== value) {
      last.current = value;
      const current = useAuthStore.getState() as unknown as Record<string, unknown>;
      const next = value as unknown as Record<string, unknown>;
      if (Object.keys(next).some((k) => next[k] !== current[k])) {
        useAuthStore.setState(next as Partial<AuthContextType>);
      }
    }
    return <>{children}</>;
  },
};
