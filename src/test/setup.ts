import { GlobalWindow } from "happy-dom";
import { afterEach, beforeEach, mock, spyOn } from "bun:test";
import { supabase } from "@/lib/supabase";
import { fakeSupabase } from "./fakeSupabase";
import { initialAuthState, useAuthStore } from "@/stores/authStore";
import { useLocaleStore } from "@/stores/localeStore";
import { getStoredLocale } from "@/i18n/core";

const win = new GlobalWindow({ url: "http://localhost:3000" });

// Bind all properties from GlobalWindow to globalThis
const props = Object.getOwnPropertyNames(win);
for (const prop of props) {
  if (!(prop in globalThis)) {
    try {
      (globalThis as any)[prop] = (win as any)[prop];
    } catch {
      // Ignore read-only properties
    }
  }
}

globalThis.window = win as any;
globalThis.document = win.document as any;
globalThis.navigator = win.navigator as any;
globalThis.location = win.location as any;
globalThis.history = win.history as any;

if (typeof window !== "undefined" && window.localStorage) {
  if (!window.localStorage.getItem("spend_locale")) {
    window.localStorage.setItem("spend_locale", "id");
  }
  // Patch the prototype: assigning window.localStorage.clear on the happy-dom Storage proxy
  // only stores an item named "clear" and never overrides the real method.
  const storageProto = Object.getPrototypeOf(window.localStorage);
  const originalClear = storageProto.clear;
  storageProto.clear = function (this: Storage) {
    originalClear.call(this);
    this.setItem("spend_locale", "id");
  };
  afterEach(() => {
    window.localStorage.setItem("spend_locale", "id");
  });
}

// Every test starts from the same world: a fresh in-memory Supabase, pristine global stores
// (auth, locale) and no leftover spies. Production code has no fake-data fallback, so tests
// must provide the data source.
beforeEach(() => {
  fakeSupabase.reset();
  useAuthStore.setState(initialAuthState, true);
  useLocaleStore.setState({ locale: getStoredLocale() });
  spyOn(supabase, "from").mockImplementation(fakeSupabase.from as any);
});

// Why spies used to leak: bun runs every test file in ONE process and `spyOn(module, "fn")`
// patches the shared module namespace, so a spy a test forgot to restore stayed active for all
// later files. `mock.restore()` undoes every spyOn/mock made during the test.
afterEach(() => {
  mock.restore();
});

const { configure } = await import("@testing-library/react");
configure({ asyncUtilTimeout: 4000 });
