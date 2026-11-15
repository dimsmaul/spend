import { useEffect, useState, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "@/stores/authStore";
import { supabase } from "@/lib/supabase";
import { sanitizeRedirectPath } from "@/lib/utils";
import { acceptInvitation } from "@/features/members";
import { useI18n } from "@/i18n";

export function useAuthCallback() {
  const navigate = useNavigate();
  const { t } = useI18n();
  const [searchParams] = useSearchParams();
  const { user, isLoading: isAuthLoading } = useAuth();

  const hashString =
    typeof window !== "undefined" && window.location.hash
      ? window.location.hash.replace(/^#/, "")
      : "";

  const initialError = (() => {
    const hp = new URLSearchParams(hashString);
    return (
      searchParams.get("error_description") ||
      searchParams.get("error") ||
      searchParams.get("message") ||
      hp.get("error_description") ||
      hp.get("error") ||
      hp.get("message")
    );
  })();

  const [asyncError, setAsyncError] = useState<string | null>(null);
  const errorMessage = initialError || asyncError;
  const hasExchangedRef = useRef(false);

  useEffect(() => {
    // 1. If error is already present in query params or hash fragment, stop
    if (initialError) {
      return;
    }

    const currentHashParams = new URLSearchParams(hashString);
    const targetRedirect = sanitizeRedirectPath(
      searchParams.get("next") ||
        searchParams.get("redirect_to") ||
        currentHashParams.get("next") ||
        currentHashParams.get("redirect_to") ||
        "/"
    );

    const type = searchParams.get("type") || currentHashParams.get("type");
    const tokenHash = searchParams.get("token_hash") || currentHashParams.get("token_hash");
    const inviteToken = searchParams.get("invite_token") || searchParams.get("token");
    const emailParam = searchParams.get("email") || currentHashParams.get("email");
    const getRecoveryRedirect = (overrideEmail?: string) => {
      const email = overrideEmail || emailParam;
      return email
        ? `/reset-password?email=${encodeURIComponent(email)}`
        : "/reset-password";
    };
    const recoveryRedirect = getRecoveryRedirect();

    // 2. Handle token_hash verification for invite or recovery type
    if (tokenHash && type === "invite") {
      if (hasExchangedRef.current) return;
      hasExchangedRef.current = true;

      supabase.auth
        .verifyOtp({ token_hash: tokenHash, type: "invite" })
        .then(async ({ data, error }) => {
          if (error) {
            setAsyncError(error.message);
          } else {
            const userEmail = data?.user?.email || emailParam;
            if (userEmail) {
              const res = await acceptInvitation(userEmail);
              if (res.error) {
                setAsyncError(res.error.message);
                return;
              }
            }
            navigate(targetRedirect, { replace: true });
          }
        })
        .catch((err: any) => {
          setAsyncError(err?.message || t("auth.callback.inviteVerifyFailed"));
        });
      return;
    }

    const rawRecoveryToken = searchParams.get("token") || currentHashParams.get("token");
    if ((tokenHash || (rawRecoveryToken && emailParam)) && type === "recovery") {
      if (hasExchangedRef.current) return;
      hasExchangedRef.current = true;

      const verifyOtpPromise = tokenHash
        ? supabase.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" })
        : supabase.auth.verifyOtp({ email: emailParam!, token: rawRecoveryToken!, type: "recovery" });

      verifyOtpPromise
        .then(async ({ data, error }) => {
          if (error) {
            setAsyncError(error.message);
          } else {
            navigate(getRecoveryRedirect(data?.user?.email), { replace: true });
          }
        })
        .catch((err: any) => {
          setAsyncError(err?.message || t("auth.callback.recoveryVerifyFailed"));
        });
      return;
    }

    // 3. Direct invite token or type=invite callback
    if (inviteToken || (type === "invite" && emailParam)) {
      if (!hasExchangedRef.current) {
        hasExchangedRef.current = true;
        acceptInvitation(emailParam || inviteToken!)
          .then((res) => {
            if (res.error) {
              setAsyncError(res.error.message);
            } else {
              navigate(targetRedirect, { replace: true });
            }
          })
          .catch((err: any) => {
            setAsyncError(err?.message || t("auth.callback.inviteActivateFailed"));
          });
        return;
      }
    }

    // 4. If PKCE authorization code exists in query string or hash
    const code = searchParams.get("code") || currentHashParams.get("code");
    if (code) {
      if (hasExchangedRef.current) return;
      hasExchangedRef.current = true;

      supabase.auth
        .exchangeCodeForSession(code)
        .then(async ({ data, error }) => {
          if (error) {
            setAsyncError(error.message);
          } else {
            if (type === "recovery") {
              navigate(getRecoveryRedirect(data?.user?.email), { replace: true });
              return;
            }
            const userEmail = data?.user?.email || emailParam;
            if (userEmail && (type === "invite" || inviteToken)) {
              const res = await acceptInvitation(userEmail);
              if (res.error) {
                setAsyncError(res.error.message);
                return;
              }
            }
            navigate(targetRedirect, { replace: true });
          }
        })
        .catch((err: any) => {
          setAsyncError(err?.message || t("auth.callback.sessionVerifyFailed"));
        });
      return;
    }

    // 5. If session is already active or restored via hash
    if (user) {
      if (type === "recovery") {
        navigate(getRecoveryRedirect(user.email), { replace: true });
        return;
      }
      if (type === "invite" || inviteToken) {
        acceptInvitation(user.email || emailParam || inviteToken!)
          .then((res) => {
            if (res.error) {
              setAsyncError(res.error.message);
            } else {
              navigate(targetRedirect, { replace: true });
            }
          })
          .catch((err: any) => {
            setAsyncError(err?.message || t("auth.callback.inviteActivateFailed"));
          });
      } else {
        navigate(targetRedirect, { replace: true });
      }
      return;
    }

    const hasTokenInHash = hashString.includes("access_token");

    // If an access token is in hash and auth is still loading, wait for Supabase to parse it
    if (hasTokenInHash && isAuthLoading) {
      return;
    }

    // 6. Direct recovery type callback fallback (when not waiting on hash token)
    if (type === "recovery" && !hasTokenInHash) {
      navigate(recoveryRedirect, { replace: true });
      return;
    }

    // 4. If auth has finished loading and no user, code, or pending access_token is present
    if (!isAuthLoading && !user && !code) {
      if (hasTokenInHash) {
        // Fallback timeout in case hash token cannot be verified by Supabase
        const tokenTimeout = setTimeout(() => {
          setAsyncError(t("auth.callback.sessionExpired"));
        }, 5000);
        return () => clearTimeout(tokenTimeout);
      }

      const timer = setTimeout(() => {
        navigate("/login", { replace: true });
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [user, isAuthLoading, searchParams, navigate, initialError, hashString]);

  return { errorMessage, backToLogin: () => navigate("/login", { replace: true }) };
}
