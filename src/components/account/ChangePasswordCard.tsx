import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { KeyRound } from "lucide-react";
import { cloudhike } from "@/lib/cloudhike-browser-client";

export function ChangePasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (next.length < 8) { toast.error("New password must be at least 8 characters."); return; }
    if (next !== confirm) { toast.error("New passwords do not match."); return; }
    setBusy(true);
    try {
      const { data } = await cloudhike.auth.getUser();
      const email = data.user?.email;
      if (!email) throw new Error("Please sign in again.");
      const check = await cloudhike.auth.signInWithPassword({ email, password: current });
      if (check.error) throw new Error("Current password is wrong.");
      const { error } = await cloudhike.auth.updateUser({ password: next });
      if (error) throw error;
      setCurrent(""); setNext(""); setConfirm("");
      toast.success("Password changed.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not change password");
    } finally {
      setBusy(false);
    }
  };

  const input = "w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600";
  return (
    <section className="bg-white rounded-xl border border-slate-200 p-6">
      <h2 className="flex items-center gap-2 text-lg font-semibold text-slate-900"><KeyRound className="w-5 h-5 text-blue-600" />Change password</h2>
      <form onSubmit={submit} className="mt-4 grid gap-3 sm:grid-cols-3">
        <input type="password" required autoComplete="current-password" placeholder="Current password" className={input} value={current} onChange={(e) => setCurrent(e.target.value)} />
        <input type="password" required autoComplete="new-password" placeholder="New password" className={input} value={next} onChange={(e) => setNext(e.target.value)} />
        <input type="password" required autoComplete="new-password" placeholder="Confirm new password" className={input} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        <button disabled={busy} className="sm:col-span-3 justify-self-start rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50">{busy ? "Saving…" : "Update password"}</button>
      </form>
    </section>
  );
}
