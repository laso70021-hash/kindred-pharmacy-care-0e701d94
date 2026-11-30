import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { PharmacyService } from "@/lib/pharmacy-service";
import { PAYMENT_METHODS } from "@/lib/billing";
import { EMPTY_CHECKOUT, type CheckoutSettings as Settings } from "@/lib/subscription-checkout";
import { inputCls, primaryBtn, ghostBtn } from "@/components/workspace/ws-ui";
export function CheckoutSettings() {
  const q = useQuery({
    queryKey: ["checkout-settings", "admin"],
    queryFn: () => PharmacyService.checkoutSettings(),
  });
  return (
    <section className="bg-white rounded-2xl p-4 sm:p-6 border space-y-3">
      <h2 className="text-lg font-black">Checkout payment settings</h2>
      <p className="text-sm text-slate-500">
        Configure receiving numbers or bank accounts and upload your payment QR image. Business
        owners see these at checkout.
      </p>
      {q.isPending ? (
        <p>Loading…</p>
      ) : q.error ? (
        <p role="alert">{q.error.message}</p>
      ) : (
        <SettingsForm key={JSON.stringify(q.data)} initial={q.data ?? EMPTY_CHECKOUT} />
      )}
    </section>
  );
}
function SettingsForm({ initial }: { initial: Settings }) {
  const [draft, setDraft] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const qc = useQueryClient();
  const qr = useQuery({
    queryKey: ["checkout-qr", draft.qr_path],
    queryFn: () => PharmacyService.billingQR(draft.qr_path),
    enabled: !!draft.qr_path,
    staleTime: 180000,
  });
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await PharmacyService.saveCheckoutSettings(draft);
      await qc.invalidateQueries({ queryKey: ["checkout-settings"] });
      toast.success("Checkout details saved");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    try {
      const path = await PharmacyService.uploadBillingQR(file);
      setDraft((d) => ({ ...d, qr_path: path }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  };
  return (
    <fieldset disabled={busy} className="space-y-4">
      <legend className="sr-only">Payment instructions</legend>
      {draft.accounts.map((a, i) => (
        <div className="grid sm:grid-cols-[1fr_1fr_1fr_auto] gap-3 rounded-xl border p-3" key={i}>
          <label className="text-xs">
            Method
            <select
              aria-label={`Payment method ${i + 1}`}
              className={inputCls}
              value={a.method}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  accounts: d.accounts.map((x, j) =>
                    j === i ? { ...x, method: e.target.value } : x,
                  ),
                }))
              }
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs">
            Receiving number / Account
            <input
              className={inputCls}
              maxLength={150}
              value={a.number}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  accounts: d.accounts.map((x, j) =>
                    j === i ? { ...x, number: e.target.value } : x,
                  ),
                }))
              }
            />
          </label>
          <label className="text-xs">
            Registered account name / Bank
            <input
              className={inputCls}
              maxLength={150}
              value={a.name}
              onChange={(e) =>
                setDraft((d) => ({
                  ...d,
                  accounts: d.accounts.map((x, j) =>
                    j === i ? { ...x, name: e.target.value } : x,
                  ),
                }))
              }
            />
          </label>
          <button
            type="button"
            className={ghostBtn}
            onClick={() =>
              setDraft((d) => ({ ...d, accounts: d.accounts.filter((_, j) => j !== i) }))
            }
          >
            Remove
          </button>
        </div>
      ))}
      <button
        type="button"
        disabled={draft.accounts.length >= 5 || busy}
        className={ghostBtn}
        onClick={() =>
          setDraft((d) => ({
            ...d,
            accounts: [
              ...d.accounts,
              {
                method:
                  PAYMENT_METHODS.find((m) => !d.accounts.some((a) => a.method === m.value))
                    ?.value ?? "mpesa",
                number: "",
                name: "",
              },
            ],
          }))
        }
      >
        Add receiving account
      </button>
      <label className="block text-xs font-bold">
        Checkout instructions
        <textarea
          className={inputCls}
          maxLength={2000}
          value={draft.instructions}
          onChange={(e) => setDraft((d) => ({ ...d, instructions: e.target.value }))}
        />
      </label>
      <label className="block text-xs font-bold">
        Upload payment QR (PNG, JPG or WebP, up to 5 MB)
        <input
          type="file"
          aria-label="Upload payment QR"
          accept="image/png,image/jpeg,image/webp"
          className="block mt-2"
          onChange={(e) => void upload(e.target.files?.[0])}
        />
      </label>
      {qr.data && (
        <div>
          <img
            src={qr.data}
            alt="Checkout QR preview"
            className="w-40 h-40 object-contain border"
          />
          <button
            type="button"
            className={ghostBtn}
            onClick={() => setDraft((d) => ({ ...d, qr_path: "" }))}
          >
            Remove QR from checkout
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-rose-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className={ghostBtn} onClick={() => setDraft(initial)}>
          Cancel
        </button>
        <button type="button" className={primaryBtn} onClick={() => void save()}>
          {busy ? "Saving…" : "Save payment settings"}
        </button>
      </div>
    </fieldset>
  );
}
