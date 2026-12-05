import { afterEach, beforeEach, expect, mock, spyOn, test } from "bun:test";
import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AppRoutes } from "@/App";
import { supabase } from "@/lib/supabase";
import { useAuthStore } from "@/stores/authStore";
import { LOCALE_STORAGE_KEY } from "@/i18n/I18nContext";

const INVITED = { id: "usr-invited-1", email: "invitee@example.test", user_metadata: {} } as any;

function Where() {
  return <span data-testid="path">{useLocation().pathname}</span>;
}

function renderAt(path: string) {
  const auth = {
    user: null,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => useAuthStore.setState({ user: null, session: null }),
  } as unknown as AuthContextType;
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <AuthContext.Provider value={auth}>
        <MemoryRouter initialEntries={[path]}>
          <Where />
          <AppRoutes />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>,
  );
}

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const submit = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Buat akun saya" })));

beforeEach(() => localStorage.setItem(LOCALE_STORAGE_KEY, "id"));
afterEach(() => {
  cleanup();
  mock.restore();
  useAuthStore.setState({ user: null, session: null });
});

test("the login page links to the invitation form", async () => {
  renderAt("/login");
  fireEvent.click(await screen.findByRole("button", { name: /kode undangan/i }));
  expect(screen.getByTestId("path").textContent).toBe("/accept-invite");
  expect(screen.getByLabelText("Kode undangan")).toBeDefined();
});

test("checks the fields before using up the code", async () => {
  const verify = spyOn(supabase.auth, "verifyOtp");
  renderAt("/accept-invite");
  await submit();
  expect(screen.getByRole("alert").textContent).toContain("Isi email dan kodenya.");
  fill("Email", "invitee@example.test");
  fill("Kode undangan", "123456");
  fill("Password baru", "short");
  await submit();
  expect(screen.getByRole("alert").textContent).toContain("Password minimal 8 karakter.");
  expect(verify).not.toHaveBeenCalled();
});

test("a wrong code says so and stays on the form", async () => {
  spyOn(supabase.auth, "verifyOtp").mockResolvedValue({ data: {}, error: { message: "expired" } } as any);
  renderAt("/accept-invite");
  fill("Email", "invitee@example.test");
  fill("Kode undangan", "000000");
  fill("Password baru", "long-enough-pw");
  await submit();
  expect(screen.getByRole("alert").textContent).toContain("Kodenya salah");
  expect(screen.getByTestId("path").textContent).toBe("/accept-invite");
});

test("signs in with the code, retries only the password, then enters the app", async () => {
  const verify = spyOn(supabase.auth, "verifyOtp").mockImplementation((async () => {
    // As the auth listener would: the code signs the person in before the password is set.
    useAuthStore.setState({ user: INVITED, session: { user: INVITED } as any });
    return { data: {}, error: null };
  }) as any);
  const update = spyOn(supabase.auth, "updateUser")
    .mockResolvedValueOnce({ data: { user: null }, error: { message: "weak" } } as any)
    .mockResolvedValue({ data: { user: INVITED }, error: null } as any);
  renderAt("/accept-invite");
  fill("Email", "invitee@example.test");
  fill("Kode undangan", "123456");
  fill("Password baru", "long-enough-pw");
  await submit();

  // Signed in by the code, yet still here to finish the password.
  expect(screen.getByRole("alert").textContent).toContain("Password ditolak");
  expect(screen.getByTestId("path").textContent).toBe("/accept-invite");
  expect(verify).toHaveBeenCalledWith({ email: "invitee@example.test", token: "123456", type: "invite" });

  fill("Password baru", "a-stronger-password");
  await submit();
  await waitFor(() => expect(screen.getByTestId("path").textContent).toBe("/"));
  expect(verify).toHaveBeenCalledTimes(1);
  expect(update).toHaveBeenLastCalledWith({ password: "a-stronger-password" });
});
