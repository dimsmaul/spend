import { create } from "zustand";

export const ACTIVE_TENANT_KEY = "spend_active_tenant";

function read(): string | null {
  try {
    return window.localStorage.getItem(ACTIVE_TENANT_KEY);
  } catch {
    return null;
  }
}

interface ActiveTenantState {
  /** The company the user works in; null = Personal. */
  activeId: string | null;
  setActive: (id: string | null) => void;
}

export const useActiveTenantStore = create<ActiveTenantState>((set) => ({
  activeId: read(),
  setActive: (id) => {
    set({ activeId: id });
    try {
      if (id) window.localStorage.setItem(ACTIVE_TENANT_KEY, id);
      else window.localStorage.removeItem(ACTIVE_TENANT_KEY);
    } catch {
      // storage unavailable: the choice lasts until reload
    }
  },
}));
