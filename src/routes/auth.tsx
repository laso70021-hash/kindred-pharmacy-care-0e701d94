import { isShiftReportPath } from "@/lib/shift-report-link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { beginGoogleSignup, cloudhike } from "@/lib/cloudhike-browser-client";
import { useAuth } from "@/hooks/useAuth";
import {
  RegistrationWizard,
  type AccountFields,
} from "@/components/registration/RegistrationWizard";
import { businessHostSlug } from "@/lib/business-domain";
import { openBusinessWorkspace } from "@/lib/cloudhike-browser-client";
import type { RegistrationInput } from "@/lib/pharmacy-types";
import { BRAND } from "@/lib/brand";
import { WorkspaceService } from "@/lib/pharmacy-service";
import { landingWorkspace } from "@/lib/workspace";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign In | Afyadawa" },
      { name: "description", content: "Sign in or create your Afyadawa account." },
      { property: "og:title", content: "Sign In | Afyadawa" },
      { property: "og:description", content: "Sign in or create your Afyadawa account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): AuthSearch => ({
    ...(search["mode"] === "signup" ? { mode: "signup" as const } : {}),
    ...(typeof search["plan"] === "string" ? { plan: search["plan"] } : {}),
    ...(search["billing"] === "monthly" || search["billing"] === "annual"
      ? { billing: search["billing"] }
      : {}),
    ...(typeof search["invite"] === "string" ? { invite: search["invite"] } : {}),
    ...(typeof search["workspace"] === "string" && /^[a-z0-9-]{1,63}$/.test(search["workspace"])
      ? { workspace: search["workspace"] }
      : {}),
    ...(typeof search["business_state"] === "string" &&
    /^[A-Za-z0-9_-]{43}$/.test(search["business_state"])
      ? { business_state: search["business_state"] }
      : {}),
    ...(search["google"] === "failed" ? { google: "failed" as const } : {}),
  }),
  component: AuthPage,
});

interface AuthSearch {
  business_state?: string;
  workspace?: string;
  mode?: "signup";
  plan?: string;
  billing?: "monthly" | "annual";
  invite?: string;
  google?: "failed";
}

type Mode = "signin" | "signup" | "forgot" | "staff";

const inputClass =
  "w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm";
const labelClass = "block text-xs font-bold text-slate-700 uppercase mb-1";

function GoogleLogo() {
  return (
    <svg
      aria-hidden="true"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      xmlns="http://www.w3.org/2000/svg"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

export function AuthPage() {
  const navigate = useNavigate();
  const search = Route.useSearch();
  const { user, isLoading, isSuperAdmin } = useAuth();
  const [mode, setMode] = useState<Mode>(
    search.invite ? "staff" : search.mode === "signup" ? "signup" : "signin",
  );
  const [email, setEmail] = useState(search.invite ?? "");
  const [fullName, setFullName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const businessRedirecting = useRef(false);

  // Once signed in (and roles are loaded), send admins to the admin dashboard and everyone else to their account.
  useEffect(() => {
    if (!isLoading && user) {
      void cloudhike
        .from("account_onboarding")
        .select("password_required")
        .eq("user_id", user.id)
        .maybeSingle()
        .then(({ data, error }) => {
          if (error) {
            toast.error("Could not check account setup. Please try again.");
            return;
          }
          if (data?.password_required) {
            void navigate({ to: "/set-password", replace: true });
            return;
          }
          const reportPath = sessionStorage.getItem("afyadawa-shift-return");
          if (reportPath && isShiftReportPath(reportPath)) {
            sessionStorage.removeItem("afyadawa-shift-return");
            window.location.assign(reportPath);
            return;
          }
          const hostSlug = businessHostSlug(window.location.hostname);
          const requested = search.workspace || sessionStorage.getItem("afyadawa-business-return");
          if (isSuperAdmin && !hostSlug) {
            void navigate({ to: "/admin", replace: true });
            return;
          }
          void WorkspaceService.workspaceDirectory(user.id, isSuperAdmin)
            .then(async (list) => {
              const ws = hostSlug
                ? list.find((w) => w.business_subdomain === hostSlug)
                : requested
                  ? list.find((w) => w.business_subdomain === requested)
                  : landingWorkspace(list);
              if (
                !hostSlug &&
                ws?.business_subdomain &&
                (window.location.hostname === "afyadawa.co.tz" ||
                  window.location.hostname === "www.afyadawa.co.tz")
              ) {
                if (businessRedirecting.current) return;
                businessRedirecting.current = true;
                sessionStorage.removeItem("afyadawa-business-return");
                const binding =
                  search.business_state ||
                  sessionStorage.getItem("afyadawa-business-state:" + ws.business_subdomain) ||
                  undefined;
                sessionStorage.removeItem("afyadawa-business-state:" + ws.business_subdomain);
                try {
                  await openBusinessWorkspace(ws.business_subdomain, binding);
                } catch (error) {
                  businessRedirecting.current = false;
                  throw error;
                }
                return;
              }
              void (ws
                ? navigate({ to: "/pharmacy", search: { id: ws.id }, replace: true })
                : navigate({ to: "/account", replace: true }));
            })
            .catch(() => void navigate({ to: "/account", replace: true }));
        });
    }
  }, [isLoading, user, isSuperAdmin, navigate, search.workspace, search.business_state]);
  useEffect(() => {
    if (search.workspace) {
      sessionStorage.setItem("afyadawa-business-return", search.workspace);
      if (search.business_state)
        sessionStorage.setItem(
          "afyadawa-business-state:" + search.workspace,
          search.business_state,
        );
    }
  }, [search.workspace, search.business_state]);
  useEffect(() => {
    if (search.google === "failed")
      setNotice("Google sign-up did not finish. Please try again or choose email and password.");
  }, [search.google]);

  const handleRegister = async ({
    registration,
    account,
  }: {
    registration: RegistrationInput;
    account: AccountFields;
  }) => {
    setBusy(true);
    setNotice(null);
    try {
      if (account.provider === "google") {
        await beginGoogleSignup(registration);
        return;
      }
      const { data, error } = await cloudhike.auth.signUp({
        email: account.email,
        password: account.password,
        options: {
          emailRedirectTo: window.location.origin + "/auth",
          data: { full_name: account.fullName, registration },
        },
      });
      if (error) throw error;
      if (!data.session) {
        setEmail(account.email);
        setNotice(
          data.user
            ? "Verify your email using the link we sent. Your business will then stay on hold for Afyadawa admin review; workspace access starts after approval. Sign in after verifying to follow its status."
            : "This email already has an Afyadawa account, so no new account or registration was submitted. Sign in, then submit your business registration from My Account. If you already have a pending application, it will remain there for admin review; you do not need to register again.",
        );
        setMode("signin");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fields = new FormData(e.currentTarget);
    const email = String(fields.get("email") ?? "");
    const password = String(fields.get("password") ?? "");
    setEmail(email);
    setPassword(password);
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "staff") {
        const { data, error } = await cloudhike.auth.signUp({
          email,
          password,
          options: {
            emailRedirectTo: window.location.origin + "/auth",
            data: { full_name: fullName },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setNotice("Account created! Confirm your email, then sign in to accept your invitation.");
          setMode("signin");
        }
      } else if (mode === "signin") {
        const { error } = await cloudhike.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) {
          if (/invalid login credentials/i.test(error.message)) {
            throw new Error(
              'Email or password is wrong. Check for typos, or click "Forgot password" to set a new one.',
            );
          }
          if (/email not confirmed/i.test(error.message)) {
            throw new Error(
              "Please confirm your email first — open the link we sent you, then sign in.",
            );
          }
          throw error;
        }
      } else {
        const { error } = await cloudhike.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw error;
        setNotice("If that email has an account, a reset link is on its way.");
        setMode("signin");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const handleOAuth = async (provider: "google") => {
    if (businessHostSlug(window.location.hostname)) {
      try {
        const response = await fetch("/api/cloudhike-auth?business_context=1", {
          cache: "no-store",
        });
        if (!response.ok) throw new Error("This business address is unavailable.");
        const context = await response.json();
        const destination = new URL("/auth", context.origin);
        if (!["https://afyadawa.co.tz", "https://www.afyadawa.co.tz"].includes(destination.origin))
          throw new Error("Invalid sign-in destination.");
        destination.searchParams.set("workspace", context.slug);
        window.location.assign(destination.href);
      } catch (error) {
        toast.error(error instanceof Error ? error.message : "Could not open sign-in.");
      }
      return;
    }
    const result = await cloudhike.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin + "/auth" },
    });
    if (result.error) {
      toast.error(result.error.message || "Sign-in failed");
      return;
    }
  };

  const heading =
    mode === "signin"
      ? "Sign In to Afyadawa"
      : mode === "signup"
        ? "Register your business"
        : mode === "staff"
          ? "Join your pharmacy team"
          : "Reset your password";

  return (
    <div className="af-auth min-h-screen bg-gradient-to-b from-blue-50/60 via-white to-slate-50 flex items-center justify-center p-4 font-sans">
      <div
        className={`bg-white rounded-2xl w-full p-6 shadow-2xl border border-slate-100 space-y-5 ${mode === "signup" ? "max-w-2xl" : "max-w-md"}`}
      >
        <Link to="/" className="flex items-center">
          <img src={BRAND.logoUrl} alt="Afyadawa" className="h-11 w-auto" />
        </Link>

        <h1 className="font-bold text-slate-900 text-lg pt-1">{heading}</h1>

        {notice && (
          <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
            {notice}
          </div>
        )}

        {mode === "signup" && (
          <RegistrationWizard
            mode="signup"
            initialPlan={search.plan}
            initialBilling={search.billing}
            busy={busy}
            onSubmit={handleRegister}
          />
        )}

        {mode === "signin" && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={() => void handleOAuth("google")}
              className="w-full h-11 rounded-xl border border-[#747775] bg-white text-[#1F1F1F] text-sm font-medium flex items-center justify-center gap-[10px] px-3 hover:bg-slate-50 transition-colors"
            >
              <GoogleLogo />
              Continue with Google
            </button>
            <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-400 uppercase pt-1">
              <span className="h-px flex-1 bg-slate-200" /> or{" "}
              <span className="h-px flex-1 bg-slate-200" />
            </div>
          </div>
        )}

        {mode !== "signup" && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "staff" && (
              <div>
                <label className={labelClass} htmlFor="fullName">
                  Full name
                </label>
                <input
                  id="fullName"
                  required
                  className={inputClass}
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                />
              </div>
            )}
            <div>
              <label className={labelClass} htmlFor="email">
                Email Address
              </label>
              <input
                id="email"
                name="email"
                autoComplete="username"
                type="email"
                required
                className={inputClass}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@pharmacy.com"
              />
            </div>
            {mode !== "forgot" && (
              <div>
                <label className={labelClass} htmlFor="password">
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  autoComplete={mode === "staff" ? "new-password" : "current-password"}
                  type="password"
                  required
                  minLength={mode === "staff" ? 8 : 1}
                  className={inputClass}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
            )}
            {mode === "signin" && (
              <div className="text-xs text-right">
                <button
                  type="button"
                  onClick={() => setMode("forgot")}
                  className="text-blue-600 hover:underline font-semibold"
                >
                  Forgot password?
                </button>
              </div>
            )}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm shadow-md transition-all"
            >
              {busy
                ? "Please wait…"
                : mode === "signin"
                  ? "Sign In"
                  : mode === "staff"
                    ? "Create staff account"
                    : "Send reset link"}
            </button>
          </form>
        )}

        <div className="text-center text-xs text-slate-500">
          {mode === "signin" ? (
            <>
              New to Afyadawa?{" "}
              <button
                onClick={() => setMode("signup")}
                className="text-blue-600 font-semibold hover:underline"
              >
                Register your business
              </button>
            </>
          ) : mode === "signup" || mode === "staff" ? (
            <>
              Already registered?{" "}
              <button
                onClick={() => setMode("signin")}
                className="text-blue-600 font-semibold hover:underline"
              >
                Sign in
              </button>
            </>
          ) : (
            <button
              onClick={() => setMode("signin")}
              className="text-blue-600 font-semibold hover:underline"
            >
              Back to sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
