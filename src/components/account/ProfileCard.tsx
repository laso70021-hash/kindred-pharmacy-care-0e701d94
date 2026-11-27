import { useState } from "react";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";
import { ProfileService } from "@/lib/pharmacy-service";

export function ProfileCard() {
  const { profile, refreshProfile } = useAuth();
  const [name, setName] = useState(profile?.full_name || "");
  const [phone, setPhone] = useState(profile?.phone || "");
  const [busy, setBusy] = useState(false);
  return (
    <section id="profile" className="scroll-mt-24 bg-white rounded-2xl border border-slate-200 p-6">
      <h2 className="text-lg font-bold">Your profile</h2>
      <p className="text-sm text-slate-500 mt-1">{profile?.email}</p>
      <form
        className="mt-4 grid gap-4 sm:grid-cols-2"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            await ProfileService.update({ full_name: name, phone });
            await refreshProfile();
            toast.success("Profile updated.");
          } catch (err) {
            toast.error(err instanceof Error ? err.message : "Could not update profile.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label className="text-sm font-medium">
          Full name
          <input
            required
            maxLength={120}
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="mt-1 w-full rounded-lg border px-3 py-2"
          />
        </label>
        <label className="text-sm font-medium">
          Phone
          <input
            type="tel"
            maxLength={30}
            autoComplete="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="mt-1 w-full rounded-lg border px-3 py-2"
          />
        </label>
        <button
          disabled={busy || !name.trim()}
          className="justify-self-start rounded-lg bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-50"
        >
          {busy ? "Saving…" : "Update profile"}
        </button>
      </form>
    </section>
  );
}
