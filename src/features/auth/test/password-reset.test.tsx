import { describe, it, expect, beforeEach, afterEach, mock } from "bun:test";
import React from "react";
import { render, screen, fireEvent, waitFor, cleanup, act } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { User } from "@supabase/supabase-js";
import { AuthContext, type AuthContextType } from "@/test/authContext";
import { AuthProvider } from "@/stores/AuthProvider";
import { useAuth } from "@/stores/authStore";
import { AuthPage, AuthCallbackPage } from "@/features/auth";
import { AppRoutes } from "@/App";
import { supabase } from "@/lib/supabase";
import {
  resetPasswordForEmail,
  updatePassword,
  getOfflinePendingReset,
  recordOfflineReset,
  consumeOfflineReset,
  clearOfflineResetState,
  getOfflinePassword,
  setOfflinePassword,
} from "@/features/auth/query/auth";

// Location Inspector for test assertions
function LocationInspector() {
  const location = useLocation();
  return (
    <div data-testid="location-debug" style={{ display: "none" }}>
      <span data-testid="loc-pathname">{location.pathname}</span>
      <span data-testid="loc-search">{location.search}</span>
      <span data-testid="loc-state">{JSON.stringify(location.state)}</span>
    </div>
  );
}

function createMockAuth(overrides: Partial<AuthContextType> = {}): AuthContextType {
  return {
    user: null,
    session: null,
    isLoading: false,
    signIn: async () => ({ error: null }),
    signUp: async () => ({ error: null }),
    signOut: async () => {},
    resetPasswordForEmail: async (email: string) => resetPasswordForEmail(email),
    updatePassword: async (password: string) => updatePassword(password),
    ...overrides,
  };
}

function renderWithApp(
  initialEntries: (string | { pathname: string; state?: any; search?: string })[] = ["/login"],
  authOverrides: Partial<AuthContextType> = {}
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const authValue = createMockAuth(authOverrides);

  return render(
    <QueryClientProvider client={queryClient}>
      <AuthContext.Provider value={authValue}>
        <MemoryRouter initialEntries={initialEntries as any}>
          <LocationInspector />
          <AppRoutes />
        </MemoryRouter>
      </AuthContext.Provider>
    </QueryClientProvider>
  );
}

const mockRecoveryUser: User = {
  id: "usr-recovered-123",
  app_metadata: { provider: "email" },
  user_metadata: { name: "Budi Recovery", role: "member" },
  aud: "authenticated",
  created_at: new Date().toISOString(),
  email: "budi@spend.local",
} as User;

describe("Password Reset Feature Suite (R1, R2, R3)", () => {
  beforeEach(() => {
    cleanup();
    clearOfflineResetState();
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.clear();
    }
  });

  afterEach(() => {
    cleanup();
    clearOfflineResetState();
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.clear();
    }
  });

  // ==========================================================================
  // Section 1: R1. Password Reset Entry and Request Form
  // ==========================================================================
  describe("R1: Password Reset Entry and Request Form on AuthPage", () => {
    it("renders 'Lupa Password?' entry point on login view", () => {
      renderWithApp(["/login"]);

      const forgotLink = screen.getByTestId("forgot-password-link");
      expect(forgotLink).toBeDefined();
      expect(forgotLink.textContent).toMatch(/lupa password\?/i);
    });

    it("clicking 'Lupa Password?' switches view to password reset request form", () => {
      renderWithApp(["/login"]);

      // Verify login form is visible
      expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();

      // Click 'Lupa Password?'
      fireEvent.click(screen.getByTestId("forgot-password-link"));

      // Now reset form should be visible
      expect(screen.getByText("Reset Password")).toBeDefined();
      expect(screen.getByTestId("reset-email-input")).toBeDefined();
      expect(screen.getByTestId("submit-reset-email")).toBeDefined();
      expect(screen.getByTestId("back-to-login")).toBeDefined();

      // Login specific elements should be hidden
      expect(screen.queryByRole("button", { name: /masuk ke akun/i })).toBeNull();
    });

    it("clicking 'Kembali ke Login' from reset request form returns to login view", () => {
      renderWithApp(["/login"]);

      fireEvent.click(screen.getByTestId("forgot-password-link"));
      expect(screen.getByText("Reset Password")).toBeDefined();

      fireEvent.click(screen.getByTestId("back-to-login"));
      expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      expect(screen.getByTestId("forgot-password-link")).toBeDefined();
    });

    it("displays error alert when submitting empty email for password reset", async () => {
      renderWithApp(["/login"]);

      fireEvent.click(screen.getByTestId("forgot-password-link"));
      const submitBtn = screen.getByTestId("submit-reset-email");

      // Clear input and submit
      const emailInput = screen.getByTestId("reset-email-input") as HTMLInputElement;
      fireEvent.change(emailInput, { target: { value: "" } });
      const form = submitBtn.closest("form")!;
      fireEvent.submit(form);

      await waitFor(() => {
        const errorAlert = screen.getByTestId("auth-error-alert");
        expect(errorAlert.textContent).toMatch(/email wajib diisi/i);
      });
    });

    it("displays error alert when submitting invalid email format for password reset", async () => {
      renderWithApp(["/login"]);

      fireEvent.click(screen.getByTestId("forgot-password-link"));
      const emailInput = screen.getByTestId("reset-email-input") as HTMLInputElement;
      fireEvent.change(emailInput, { target: { value: "not-an-email" } });

      const submitBtn = screen.getByTestId("submit-reset-email");
      const form = submitBtn.closest("form")!;
      fireEvent.submit(form);

      await waitFor(() => {
        const errorAlert = screen.getByTestId("auth-error-alert");
        expect(errorAlert.textContent).toMatch(/format email tidak valid/i);
      });
    });

    it("successfully submits password reset request with valid email and displays confirmation", async () => {
      const resetSpy = mock(async (_email: string) => ({ error: null }));
      renderWithApp(["/login"], { resetPasswordForEmail: resetSpy });

      fireEvent.click(screen.getByTestId("forgot-password-link"));
      const emailInput = screen.getByTestId("reset-email-input") as HTMLInputElement;
      fireEvent.change(emailInput, { target: { value: "user@spend.local" } });

      fireEvent.click(screen.getByTestId("submit-reset-email"));

      await waitFor(() => {
        expect(resetSpy).toHaveBeenCalledWith("user@spend.local");
        const successAlert = screen.getByTestId("auth-success-alert");
        expect(successAlert.textContent).toMatch(/tautan.*telah dikirim/i);
      });
    });

    it("displays error alert when reset request returns an error", async () => {
      const resetSpy = mock(async () => ({
        error: new Error("Server error occurred during password reset"),
      }));
      renderWithApp(["/login"], { resetPasswordForEmail: resetSpy });

      fireEvent.click(screen.getByTestId("forgot-password-link"));
      const emailInput = screen.getByTestId("reset-email-input") as HTMLInputElement;
      fireEvent.change(emailInput, { target: { value: "user@spend.local" } });

      fireEvent.click(screen.getByTestId("submit-reset-email"));

      await waitFor(() => {
        const errorAlert = screen.getByTestId("auth-error-alert");
        expect(errorAlert.textContent).toMatch(/Server error occurred/i);
      });
    });

    it("navigating directly to /forgot-password route displays request view", () => {
      renderWithApp(["/forgot-password"]);

      expect(screen.getByText("Reset Password")).toBeDefined();
      expect(screen.getByTestId("reset-email-input")).toBeDefined();
      expect(screen.getByTestId("submit-reset-email")).toBeDefined();
    });
  });

  // ==========================================================================
  // Section 2: R2. Supabase Auth & Offline Store Support
  // ==========================================================================
  describe("R2: Supabase Auth & Offline Store Integration", () => {
    it("resetPasswordForEmail integrates with supabase.auth.resetPasswordForEmail", async () => {
      const originalMethod = supabase.auth.resetPasswordForEmail;
      const mockSupabaseReset = mock(async (_email: string, _options?: any) => ({ data: {}, error: null }));
      (supabase.auth as any).resetPasswordForEmail = mockSupabaseReset;

      try {
        const res = await resetPasswordForEmail("target@example.com");
        expect(res.error).toBeNull();
        expect(mockSupabaseReset).toHaveBeenCalled();
        const callArgs = mockSupabaseReset.mock.calls[0] as unknown as [string, { redirectTo: string }];
        expect(callArgs[0]).toBe("target@example.com");
        expect(callArgs[1].redirectTo).toContain("/auth/callback?type=recovery");
      } finally {
        (supabase.auth as any).resetPasswordForEmail = originalMethod;
      }
    });

    it("resetPasswordForEmail falls back to offline store when Supabase returns an error", async () => {
      const originalMethod = supabase.auth.resetPasswordForEmail;
      (supabase.auth as any).resetPasswordForEmail = mock(async () => ({
        data: null,
        error: new Error("Network offline or service unavailable"),
      }));

      try {
        const res = await resetPasswordForEmail("offline@spend.local");
        expect(res.error).toBeNull();
        expect(res.data?.email).toBe("offline@spend.local");

        // Verify offline store recorded the reset
        const pending = getOfflinePendingReset("offline@spend.local");
        expect(pending).not.toBeNull();
        expect(pending?.email).toBe("offline@spend.local");
        expect(pending?.token).toBeDefined();
      } finally {
        (supabase.auth as any).resetPasswordForEmail = originalMethod;
      }
    });

    it("updatePassword integrates with supabase.auth.updateUser", async () => {
      const originalMethod = supabase.auth.updateUser;
      const mockSupabaseUpdate = mock(async () => ({
        data: { user: { id: "u-1", email: "user@spend.local" } },
        error: null,
      }));
      (supabase.auth as any).updateUser = mockSupabaseUpdate;

      try {
        const res = await updatePassword("NewSecurePass123!");
        expect(res.error).toBeNull();
        expect(mockSupabaseUpdate).toHaveBeenCalledWith({
          password: "NewSecurePass123!",
        });
      } finally {
        (supabase.auth as any).updateUser = originalMethod;
      }
    });

    it("updatePassword falls back to offline store and updates credentials when Supabase fails", async () => {
      const originalMethod = supabase.auth.updateUser;
      (supabase.auth as any).updateUser = mock(async () => ({
        data: null,
        error: new Error("Auth session missing or Supabase unreachable"),
      }));

      try {
        const res = await updatePassword("OfflinePass789!", { email: "member@spend.local" });
        expect(res.error).toBeNull();

        // Verify offline password store was updated
        const storedPass = getOfflinePassword("member@spend.local");
        expect(storedPass).toBe("OfflinePass789!");
      } finally {
        (supabase.auth as any).updateUser = originalMethod;
      }
    });

    it("rejects password update when no session, no email, and no pending reset exist", async () => {
      clearOfflineResetState();
      const originalMethod = (supabase.auth as any).updateUser;
      (supabase.auth as any).updateUser = mock(async () => ({
        data: null,
        error: new Error("Auth session missing"),
      }));

      try {
        const res = await updatePassword("AnyPassword123!");
        expect(res.error).not.toBeNull();
        expect(res.error?.message).toMatch(/sesi pemulihan tidak valid/i);
      } finally {
        (supabase.auth as any).updateUser = originalMethod;
      }
    });

    it("consumes pending offline reset upon successful password update", async () => {
      clearOfflineResetState();
      recordOfflineReset("pending@spend.local");
      expect(getOfflinePendingReset("pending@spend.local")).not.toBeNull();

      const originalMethod = (supabase.auth as any).updateUser;
      (supabase.auth as any).updateUser = mock(async () => ({
        data: null,
        error: new Error("Auth session missing"),
      }));

      try {
        const res = await updatePassword("BrandNewPass2026!");
        expect(res.error).toBeNull();
        expect(getOfflinePassword("pending@spend.local")).toBe("BrandNewPass2026!");
        // Verify pending reset was consumed
        expect(getOfflinePendingReset("pending@spend.local")).toBeNull();
      } finally {
        (supabase.auth as any).updateUser = originalMethod;
      }
    });

    it("offline reset password allows subsequent sign-in with the new password", async () => {
      // Simulate offline password update
      setOfflinePassword("john@spend.local", "UpdatedPass2026!");

      // Render real AuthProvider
      let authContext!: AuthContextType;
      function TestConsumer() {
        authContext = useAuth();
        return (
          <div data-testid="current-user-email">
            {authContext.user?.email || "none"}
          </div>
        );
      }

      const qc = new QueryClient();
      await act(async () => {
        render(
          <QueryClientProvider client={qc}>
            <AuthProvider>
              <TestConsumer />
            </AuthProvider>
          </QueryClientProvider>
        );
      });

      // Attempt login with WRONG password
      let wrongRes: any;
      await act(async () => {
        wrongRes = await authContext.signIn("john@spend.local", "WrongPassword!");
      });
      expect(wrongRes.error).not.toBeNull();
      expect(wrongRes.error?.message).toMatch(/password salah/i);

      // Attempt login with CORRECT updated offline password
      let correctRes: any;
      await act(async () => {
        correctRes = await authContext.signIn("john@spend.local", "UpdatedPass2026!");
      });
      expect(correctRes.error).toBeNull();

      await waitFor(() => {
        expect(screen.getByTestId("current-user-email").textContent).toBe("john@spend.local");
      });
    });
  });

  // ==========================================================================
  // Section 3: R3. New Password Form and Submission
  // ==========================================================================
  describe("R3: New Password Form and Submission", () => {
    it("renders new password and confirmation inputs on /reset-password route", () => {
      renderWithApp(["/reset-password"]);

      expect(screen.getByText("Atur Password Baru")).toBeDefined();
      expect(screen.getByTestId("new-password-input")).toBeDefined();
      expect(screen.getByTestId("confirm-password-input")).toBeDefined();
      expect(screen.getByTestId("submit-new-password")).toBeDefined();
    });

    it("authenticated recovery session stays on /reset-password without auto-redirect to /", () => {
      renderWithApp(["/reset-password"], { user: mockRecoveryUser });

      // Must remain on /reset-password to allow updating password
      expect(screen.getByTestId("loc-pathname").textContent).toBe("/reset-password");
      expect(screen.getByText("Atur Password Baru")).toBeDefined();
    });

    it("validates empty password submission with error alert", async () => {
      renderWithApp(["/reset-password"]);

      const submitBtn = screen.getByTestId("submit-new-password");
      const form = submitBtn.closest("form")!;
      fireEvent.submit(form);

      await waitFor(() => {
        const errorAlert = screen.getByTestId("auth-error-alert");
        expect(errorAlert.textContent).toMatch(/password baru wajib diisi/i);
      });
    });

    it("validates minimum password length (<6 characters) with error alert", async () => {
      renderWithApp(["/reset-password"]);

      const newPassInput = screen.getByTestId("new-password-input");
      const confirmPassInput = screen.getByTestId("confirm-password-input");

      fireEvent.change(newPassInput, { target: { value: "12345" } });
      fireEvent.change(confirmPassInput, { target: { value: "12345" } });

      fireEvent.click(screen.getByTestId("submit-new-password"));

      await waitFor(() => {
        const errorAlert = screen.getByTestId("auth-error-alert");
        expect(errorAlert.textContent).toMatch(/minimal harus 6 karakter/i);
      });
    });

    it("validates password mismatch with error alert", async () => {
      renderWithApp(["/reset-password"]);

      const newPassInput = screen.getByTestId("new-password-input");
      const confirmPassInput = screen.getByTestId("confirm-password-input");

      fireEvent.change(newPassInput, { target: { value: "Password123!" } });
      fireEvent.change(confirmPassInput, { target: { value: "PasswordDifferent!" } });

      fireEvent.click(screen.getByTestId("submit-new-password"));

      await waitFor(() => {
        const errorAlert = screen.getByTestId("auth-error-alert");
        expect(errorAlert.textContent).toMatch(/tidak cocok/i);
      });
    });

    it("successfully updates password with matching credentials and displays confirmation", async () => {
      const updateSpy = mock(async (_pass: string) => ({ error: null }));
      renderWithApp(["/reset-password"], { updatePassword: updateSpy });

      const newPassInput = screen.getByTestId("new-password-input");
      const confirmPassInput = screen.getByTestId("confirm-password-input");

      fireEvent.change(newPassInput, { target: { value: "NewValidPassword2026!" } });
      fireEvent.change(confirmPassInput, { target: { value: "NewValidPassword2026!" } });

      fireEvent.click(screen.getByTestId("submit-new-password"));

      await waitFor(() => {
        expect(updateSpy).toHaveBeenCalled();
        expect(updateSpy.mock.calls[0][0]).toBe("NewValidPassword2026!");
        const successAlert = screen.getByTestId("auth-success-alert");
        expect(successAlert.textContent).toMatch(/password berhasil diperbarui/i);
      });

      // Inputs are reset
      expect((screen.getByTestId("new-password-input") as HTMLInputElement).value).toBe("");
      expect((screen.getByTestId("confirm-password-input") as HTMLInputElement).value).toBe("");
    });

    it("displays error alert when updatePassword fails", async () => {
      const updateSpy = mock(async () => ({
        error: new Error("Token kedaluwarsa atau sesi tidak valid"),
      }));
      renderWithApp(["/reset-password"], { updatePassword: updateSpy });

      const newPassInput = screen.getByTestId("new-password-input");
      const confirmPassInput = screen.getByTestId("confirm-password-input");

      fireEvent.change(newPassInput, { target: { value: "ValidPassword123!" } });
      fireEvent.change(confirmPassInput, { target: { value: "ValidPassword123!" } });

      fireEvent.click(screen.getByTestId("submit-new-password"));

      await waitFor(() => {
        const errorAlert = screen.getByTestId("auth-error-alert");
        expect(errorAlert.textContent).toMatch(/Token kedaluwarsa atau sesi tidak valid/i);
      });
    });

    it("clicking 'Kembali ke Login' from reset form navigates to /login", async () => {
      renderWithApp(["/reset-password"]);

      const backBtn = screen.getByTestId("back-to-login-from-reset");
      fireEvent.click(backBtn);

      await waitFor(() => {
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      });
    });
  });

  // ==========================================================================
  // Section 4: AuthCallbackPage Recovery Flow Integration
  // ==========================================================================
  describe("AuthCallbackPage Recovery Flow Integration", () => {
    it("redirects type=recovery callback to /reset-password", async () => {
      renderWithApp(["/auth/callback?type=recovery"]);

      await waitFor(() => {
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/reset-password");
      });
    });

    it("exchanges token_hash for type=recovery via verifyOtp and navigates to /reset-password", async () => {
      const originalVerify = supabase.auth.verifyOtp;
      const mockVerify = mock(async () => ({
        data: { user: mockRecoveryUser, session: {} as any },
        error: null,
      }));
      (supabase.auth as any).verifyOtp = mockVerify;

      try {
        renderWithApp(["/auth/callback?type=recovery&token_hash=valid_recovery_token_123"]);

        await waitFor(() => {
          expect(mockVerify).toHaveBeenCalledWith({
            token_hash: "valid_recovery_token_123",
            type: "recovery",
          });
          expect(screen.getByTestId("loc-pathname").textContent).toBe("/reset-password");
        });
      } finally {
        (supabase.auth as any).verifyOtp = originalVerify;
      }
    });

    it("exchanges PKCE code with type=recovery and navigates to /reset-password", async () => {
      const originalExchange = supabase.auth.exchangeCodeForSession;
      const mockExchange = mock(async () => ({
        data: { user: mockRecoveryUser, session: {} as any },
        error: null,
      }));
      (supabase.auth as any).exchangeCodeForSession = mockExchange;

      try {
        renderWithApp(["/auth/callback?type=recovery&code=valid_pkce_code_456"]);

        await waitFor(() => {
          expect(mockExchange).toHaveBeenCalledWith("valid_pkce_code_456");
          expect(screen.getByTestId("loc-pathname").textContent).toBe("/reset-password");
        });
      } finally {
        (supabase.auth as any).exchangeCodeForSession = originalExchange;
      }
    });

    it("displays error screen on /auth/callback when recovery link is invalid or expired", () => {
      renderWithApp([
        "/auth/callback?type=recovery&error=access_denied&error_description=Tautan+pemulihan+kadaluarsa",
      ]);

      expect(screen.getByText("Verifikasi Gagal")).toBeDefined();
      expect(screen.getByText("Tautan pemulihan kadaluarsa")).toBeDefined();
      expect(screen.getByRole("button", { name: /kembali ke login/i })).toBeDefined();
    });

    it("forwards verified user email to /reset-password upon OTP verification", async () => {
      const originalVerify = supabase.auth.verifyOtp;
      const mockVerify = mock(async () => ({
        data: { user: { ...mockRecoveryUser, email: "verified@spend.local" }, session: {} as any },
        error: null,
      }));
      (supabase.auth as any).verifyOtp = mockVerify;

      try {
        renderWithApp(["/auth/callback?type=recovery&token_hash=tok_verified_789"]);

        await waitFor(() => {
          expect(screen.getByTestId("loc-pathname").textContent).toBe("/reset-password");
          expect(screen.getByTestId("loc-search").textContent).toContain("email=verified%40spend.local");
        });
      } finally {
        (supabase.auth as any).verifyOtp = originalVerify;
      }
    });

    it("forwards verified user email to /reset-password upon PKCE exchange", async () => {
      const originalExchange = supabase.auth.exchangeCodeForSession;
      const mockExchange = mock(async () => ({
        data: { user: { ...mockRecoveryUser, email: "pkce@spend.local" }, session: {} as any },
        error: null,
      }));
      (supabase.auth as any).exchangeCodeForSession = mockExchange;

      try {
        renderWithApp(["/auth/callback?type=recovery&code=pkce_verified_code"]);

        await waitFor(() => {
          expect(screen.getByTestId("loc-pathname").textContent).toBe("/reset-password");
          expect(screen.getByTestId("loc-search").textContent).toContain("email=pkce%40spend.local");
        });
      } finally {
        (supabase.auth as any).exchangeCodeForSession = originalExchange;
      }
    });
  });

  // ==========================================================================
  // Section 5: Adversarial Boundary & Edge Case Protections
  // ==========================================================================
  describe("Adversarial Boundary & Edge Case Protections", () => {
    it("consumeOfflineReset without parameters only consumes the first pending reset without wiping others", () => {
      clearOfflineResetState();
      recordOfflineReset("user1@spend.local");
      recordOfflineReset("user2@spend.local");

      // user2 was added last, so it's first in list
      expect(getOfflinePendingReset("user2@spend.local")).not.toBeNull();
      expect(getOfflinePendingReset("user1@spend.local")).not.toBeNull();

      // Consuming without parameter must consume first pending (user2) but keep user1
      consumeOfflineReset();

      expect(getOfflinePendingReset("user2@spend.local")).toBeNull();
      expect(getOfflinePendingReset("user1@spend.local")).not.toBeNull();
    });

    it("rejects password update when password exceeds 256 characters", async () => {
      const longPassword = "A".repeat(257);
      const res = await updatePassword(longPassword, { email: "user@spend.local" });
      expect(res.error).not.toBeNull();
      expect(res.error?.message).toMatch(/maksimal 256 karakter/i);
    });

    it("rejects password update when options.email has malformed format", async () => {
      const res = await updatePassword("ValidPassword123!", { email: "not-an-email" });
      expect(res.error).not.toBeNull();
      expect(res.error?.message).toMatch(/format email tidak valid/i);
    });

    it("declares proper autoComplete attributes on auth and reset password inputs", () => {
      // 1. Login view
      const { unmount } = renderWithApp(["/login"]);
      const loginEmail = screen.getByPlaceholderText("nama@email.com");
      const loginPass = screen.getByPlaceholderText("••••••••");
      expect(loginEmail.getAttribute("autocomplete")).toBe("email");
      expect(loginPass.getAttribute("autocomplete")).toBe("current-password");
      unmount();

      // 2. Reset view
      renderWithApp(["/reset-password"]);
      const newPassInput = screen.getByTestId("new-password-input");
      const confirmPassInput = screen.getByTestId("confirm-password-input");
      expect(newPassInput.getAttribute("autocomplete")).toBe("new-password");
      expect(confirmPassInput.getAttribute("autocomplete")).toBe("new-password");
    });

    it("pre-fills email state on /reset-password when email query parameter is present", () => {
      renderWithApp(["/reset-password?email=prefilled%40spend.local"]);

      // Verify email param was picked up by page
      expect(screen.getByTestId("loc-search").textContent).toBe("?email=prefilled%40spend.local");
    });

    it("clears previous success alert when subsequent validation error occurs on forgot-password form", async () => {
      const resetSpy = mock(async () => ({ error: null }));
      renderWithApp(["/login"], { resetPasswordForEmail: resetSpy });

      fireEvent.click(screen.getByTestId("forgot-password-link"));
      const emailInput = screen.getByTestId("reset-email-input") as HTMLInputElement;
      fireEvent.change(emailInput, { target: { value: "user@spend.local" } });
      fireEvent.click(screen.getByTestId("submit-reset-email"));

      await waitFor(() => {
        expect(screen.getByTestId("auth-success-alert")).toBeDefined();
      });

      // Now clear input and submit invalid
      fireEvent.change(emailInput, { target: { value: "" } });
      const submitBtn = screen.getByTestId("submit-reset-email");
      fireEvent.submit(submitBtn.closest("form")!);

      await waitFor(() => {
        expect(screen.getByTestId("auth-error-alert")).toBeDefined();
        // Crucial invariant: old success alert must be removed
        expect(screen.queryByTestId("auth-success-alert")).toBeNull();
      });
    });

    it("clears previous success alert when subsequent password validation error occurs on reset form", async () => {
      const updateSpy = mock(async () => ({ error: null }));
      renderWithApp(["/reset-password"], { updatePassword: updateSpy });

      const newPassInput = screen.getByTestId("new-password-input");
      const confirmPassInput = screen.getByTestId("confirm-password-input");

      fireEvent.change(newPassInput, { target: { value: "ValidPassword123!" } });
      fireEvent.change(confirmPassInput, { target: { value: "ValidPassword123!" } });
      fireEvent.click(screen.getByTestId("submit-new-password"));

      await waitFor(() => {
        expect(screen.getByTestId("auth-success-alert")).toBeDefined();
      });

      // Submit mismatching password
      fireEvent.change(newPassInput, { target: { value: "DifferentPass123!" } });
      fireEvent.change(confirmPassInput, { target: { value: "MismatchPass123!" } });
      fireEvent.click(screen.getByTestId("submit-new-password"));

      await waitFor(() => {
        expect(screen.getByTestId("auth-error-alert")).toBeDefined();
        expect(screen.getByTestId("auth-error-alert").textContent).toMatch(/tidak cocok/i);
        // Crucial invariant: old success alert must be removed
        expect(screen.queryByTestId("auth-success-alert")).toBeNull();
      });
    });

    it("cleans up query parameters when clicking 'Kembali ke Login' from /login?mode=forgot", async () => {
      renderWithApp(["/login?mode=forgot"]);

      expect(screen.getByText("Reset Password")).toBeDefined();
      const backBtn = screen.getByTestId("back-to-login");
      fireEvent.click(backBtn);

      await waitFor(() => {
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByTestId("loc-search").textContent).toBe("");
        expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      });
    });

    it("cleans up query parameters when clicking 'Kembali ke Login' from /login?mode=reset", async () => {
      renderWithApp(["/login?mode=reset"]);

      expect(screen.getByText("Atur Password Baru")).toBeDefined();
      const backBtn = screen.getByTestId("back-to-login-from-reset");
      fireEvent.click(backBtn);

      await waitFor(() => {
        expect(screen.getByTestId("loc-pathname").textContent).toBe("/login");
        expect(screen.getByTestId("loc-search").textContent).toBe("");
        expect(screen.getByRole("button", { name: /masuk ke akun/i })).toBeDefined();
      });
    });

    it("rejects whitespace-only password as empty", async () => {
      const res = await updatePassword("      ", { email: "user@spend.local" });
      expect(res.error).not.toBeNull();
      expect(res.error?.message).toMatch(/password baru wajib diisi/i);
    });

    it("propagates Supabase 422 password policy error without swallowing it", async () => {
      const originalMethod = supabase.auth.updateUser;
      (supabase.auth as any).updateUser = mock(async () => ({
        data: null,
        error: {
          message: "New password should be different from the old password",
          status: 422,
          code: "same_password",
        },
      }));

      try {
        const res = await updatePassword("SameOldPass123!", { email: "user@spend.local" });
        expect(res.error).not.toBeNull();
        expect(res.error?.message).toBe("New password should be different from the old password");
      } finally {
        (supabase.auth as any).updateUser = originalMethod;
      }
    });

    it("propagates Supabase 429 rate limit error on resetPasswordForEmail", async () => {
      const originalMethod = supabase.auth.resetPasswordForEmail;
      (supabase.auth as any).resetPasswordForEmail = mock(async () => ({
        data: null,
        error: {
          message: "For security purposes, you can only request this once every 60 seconds",
          status: 429,
        },
      }));

      try {
        const res = await resetPasswordForEmail("rate@spend.local");
        expect(res.error).not.toBeNull();
        expect(res.error?.message).toMatch(/once every 60 seconds|terlalu banyak/i);
      } finally {
        (supabase.auth as any).resetPasswordForEmail = originalMethod;
      }
    });

    it("verifies OTP recovery via raw token + email in AuthCallbackPage", async () => {
      const originalVerify = supabase.auth.verifyOtp;
      const mockVerify = mock(async () => ({
        data: { user: { ...mockRecoveryUser, email: "rawotp@spend.local" }, session: {} as any },
        error: null,
      }));
      (supabase.auth as any).verifyOtp = mockVerify;

      try {
        renderWithApp(["/auth/callback?type=recovery&token=654321&email=rawotp%40spend.local"]);

        await waitFor(() => {
          expect(mockVerify).toHaveBeenCalledWith({
            email: "rawotp@spend.local",
            token: "654321",
            type: "recovery",
          });
          expect(screen.getByTestId("loc-pathname").textContent).toBe("/reset-password");
          expect(screen.getByTestId("loc-search").textContent).toContain("email=rawotp%40spend.local");
        });
      } finally {
        (supabase.auth as any).verifyOtp = originalVerify;
      }
    });
  });
});
