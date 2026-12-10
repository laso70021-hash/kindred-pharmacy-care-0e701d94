import { useEffect, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { cloudhike } from "@/lib/cloudhike-browser-client";
import { NEW_PASSWORD_MIN_LENGTH, NEW_PASSWORD_MAX_LENGTH, newPasswordError } from '@/lib/password-policy';

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Set a New Password | Afyadawa" },
      { name: "description", content: "Choose a new password for your Afyadawa account." },
      { property: "og:title", content: "Set a New Password | Afyadawa" },
      { property: "og:description", content: "Choose a new password for your Afyadawa account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPasswordPage,
});

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [passwordError, setPasswordError] = useState<string|null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (new URLSearchParams(window.location.hash.slice(1)).has("native_reset")) setReady(true);
    // AuthProvider owns the application's auth listener. Recovery uses the
    // one-use email token or the existing authenticated session.
    cloudhike.auth.getSession().then(({ data }) => {
      if (data.session) setReady(true);
    }).catch(()=>{});
  }, []);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const fields=new FormData(e.currentTarget),entered=String(fields.get('new-password')??''),confirmed=String(fields.get('confirm-password')??'');
    setPassword(entered);setConfirmation(confirmed);
    const validation=newPasswordError(entered,confirmed);setPasswordError(validation);if(validation)return;
    setBusy(true);
    try{
      const { error } = await cloudhike.auth.updateUser({ password:entered });
      if(error)throw error;
      toast.success("Password updated");
      // The sign-in route waits for roles and chooses the account's own workspace.
      await navigate({ to: "/auth", replace: true });
    }catch(error){toast.error(error instanceof Error?error.message:'Password could not be saved.');}
    finally{setBusy(false);}
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50/60 via-white to-slate-50 flex items-center justify-center p-4 font-sans">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-100 space-y-4">
        <h1 className="font-bold text-slate-900 text-lg">Set a new password</h1>
        {!ready ? (
          <p className="text-sm text-slate-500">
            Open this page from the reset link in your email. If the link expired, request a new one from the sign-in page.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="password" className="block text-xs font-bold text-slate-700 uppercase mb-1">New password</label>
              <input
                id="password"
                name="new-password"
                autoComplete="new-password"
                type="password"
                required
                minLength={NEW_PASSWORD_MIN_LENGTH}
                maxLength={NEW_PASSWORD_MAX_LENGTH}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
              />
            </div>
            <div>
              <label htmlFor="confirmPassword" className="block text-xs font-bold text-slate-700 uppercase mb-1">Confirm new password</label>
              <input id="confirmPassword" name="confirm-password" autoComplete="new-password" type="password" required minLength={NEW_PASSWORD_MIN_LENGTH} maxLength={NEW_PASSWORD_MAX_LENGTH} value={confirmation} onChange={e=>{setConfirmation(e.target.value);setPasswordError(null);}} aria-invalid={Boolean(passwordError)} aria-describedby={passwordError?'reset-password-error':undefined} className="w-full px-4 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm" />
            </div>
            {passwordError&&<p id="reset-password-error" role="alert" className="text-xs text-red-600">{passwordError}</p>}
            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-sm shadow-md transition-all"
            >
              {busy ? "Saving…" : "Save new password"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
