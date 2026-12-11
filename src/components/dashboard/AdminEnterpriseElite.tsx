import { useState, useRef } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Settings2, Save, RefreshCw } from "lucide-react";
import { EnterpriseService } from "@/lib/pharmacy-service";
import {
  ENTERPRISE_FEATURES,
  emptyEnterprise,
  type EnterpriseConfiguration,
  type EnterpriseBusiness,
  type EnterpriseFeature,
} from "@/lib/enterprise-elite";
import { Field, inputCls, primaryBtn, ghostBtn } from "@/components/workspace/ws-ui";

export function AdminEnterpriseElite() {
  const client = useQueryClient();
  const [selected, setSelected] = useState("");
  const [search, setSearch] = useState("");
  const query = useQuery({
    queryKey: ["admin-enterprise-elite"],
    queryFn: () => EnterpriseService.businesses(),
    retry: false,
  });
  const businesses = query.data ?? [];
  const business = businesses.find((b) => b.id === selected);
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-lg font-black">
          <Settings2 className="size-5 text-blue-600" />
          Enterprise Elite
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Assign services, agreed pricing and capacity to an individual business. Standard plans
          continue to apply unless an override is active.
        </p>
        <button
          type="button"
          className={`${ghostBtn} mt-3`}
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          <RefreshCw className="size-4" />
          Reload businesses
        </button>
      </div>
      {query.isPending ? (
        <p role="status">Loading business configurations…</p>
      ) : query.error ? (
        <div role="alert" className="rounded-xl border p-4">
          Could not load Enterprise Elite.{" "}
          <button className={ghostBtn} onClick={() => void query.refetch()}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="grid gap-4 lg:grid-cols-[290px_minmax(0,1fr)]">
            <aside className="min-w-0 rounded-2xl border border-slate-200 bg-white p-3">
              <label className="block text-xs font-bold mb-2" htmlFor="enterprise-search">
                Find business
              </label>
              <input
                id="enterprise-search"
                className={inputCls}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search business name"
              />
              <div
                className="mt-3 max-h-[520px] space-y-1 overflow-y-auto"
                aria-label="Enterprise businesses"
              >
                {businesses
                  .filter((b) => b.name.toLowerCase().includes(search.toLowerCase()))
                  .map((b) => (
                    <button
                      key={b.id}
                      onClick={() => setSelected(b.id)}
                      className={`w-full rounded-xl px-3 py-3 text-left ${selected === b.id ? "bg-blue-50 ring-1 ring-blue-300" : "hover:bg-slate-50"}`}
                    >
                      <span className="block text-sm font-bold break-words">{b.name}</span>
                      <span className="block text-xs text-slate-500 mt-1">
                        {b.account_type === "other"
                          ? "Other Business"
                          : b.business_type === "supplier"
                            ? "Supplier"
                            : "Pharmacy"}{" "}
                        · {b.business_category}
                      </span>
                      <span className="text-xs text-blue-700">
                        {b.configuration?.active ? "Configured" : "Standard service"}
                      </span>
                    </button>
                  ))}
              </div>
            </aside>
            {business ? (
              <EnterpriseEditor
                key={`${business.id}:${business.configuration?.revision ?? 0}`}
                business={business}
                onSaved={async () => {
                  await Promise.all([
                    client.invalidateQueries({ queryKey: ["admin-enterprise-elite"] }),
                    client.invalidateQueries({ queryKey: ["workspaces"] }),
                    client.invalidateQueries({ queryKey: ["plan-access"] }),
                  ]);
                }}
              />
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 p-8 text-sm text-slate-500">
                Choose a pharmacy, supplier or other business to configure its Enterprise Elite
                services.
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
function EnterpriseEditor({
  business,
  onSaved,
}: {
  business: EnterpriseBusiness;
  onSaved: () => Promise<void>;
}) {
  const [draft, setDraft] = useState<EnterpriseConfiguration>(
    business.configuration ?? emptyEnterprise(business.id),
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState(false);
  const request = useRef<{ payload: string; id: string } | null>(null);
  const update = <K extends keyof EnterpriseConfiguration>(
    key: K,
    value: EnterpriseConfiguration[K],
  ) => {
    setDraft((d) => ({ ...d, [key]: value }));
    setSaved(false);
    setNotice("");
  };
  const number = (
    key: "max_branches" | "max_employees" | "ai_monthly_tokens" | "price_tzs",
    label: string,
    hint: string,
  ) => (
    <Field label={label} hint={hint}>
      <input
        type="number"
        min={key === "max_branches" || key === "max_employees" ? 1 : 0}
        step={key === "price_tzs" ? "0.01" : "1"}
        className={inputCls}
        value={draft[key] ?? ""}
        onChange={(e) => update(key, e.target.value === "" ? null : Number(e.target.value))}
      />
    </Field>
  );
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice("");
    try {
      const { business_id, revision, ...payload } = draft;
      const serialized = JSON.stringify(payload);
      if (request.current?.payload !== serialized)
        request.current = { payload: serialized, id: crypto.randomUUID() };
      const result = await EnterpriseService.save(
        business_id,
        revision,
        payload,
        request.current.id,
      );
      setDraft(result);
      setSaved(true);
      setNotice("Enterprise configuration saved.");
      await onSaved();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not save configuration");
    } finally {
      setBusy(false);
    }
  };
  return (
    <form
      onSubmit={submit}
      className="min-w-0 space-y-4 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5"
    >
      <div>
        <h3 className="text-lg font-black">{business.name}</h3>
        <p className="text-xs text-slate-500">
          {business.business_type === "supplier" ? "Supplier" : "Retail / pharmacy"} architecture ·
          revision {draft.revision}
        </p>
      </div>
      <fieldset disabled={busy} className="space-y-5">
        <label className="flex gap-3 rounded-xl border border-blue-200 bg-blue-50 p-3">
          <input
            type="checkbox"
            checked={draft.active}
            onChange={(e) => update("active", e.target.checked)}
          />
          <span className="text-sm font-bold">Activate Enterprise Elite for this business</span>
        </label>
        <Field
          label="Service end date"
          hint="Leave empty for no additional service end date. The business subscription must still be current."
        >
          <input
            type="date"
            className={inputCls}
            value={draft.ends_at?.slice(0, 10) ?? ""}
            onChange={(e) =>
              update(
                "ends_at",
                e.target.value ? new Date(e.target.value + "T23:59:59").toISOString() : null,
              )
            }
          />
        </Field>
        <section className="space-y-3">
          <h4 className="text-sm font-black">Custom services</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {Object.entries(ENTERPRISE_FEATURES).map(([key, label]) => (
              <label key={key} className="flex items-start gap-2 rounded-xl border p-3 text-sm">
                <input
                  type="checkbox"
                  disabled={key === "forecasting" && business.business_type !== "supplier"}
                  checked={draft.features.includes(key as EnterpriseFeature)}
                  onChange={(e) =>
                    update(
                      "features",
                      e.target.checked
                        ? [...draft.features, key as EnterpriseFeature]
                        : draft.features.filter((f) => f !== key),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
          <p className="text-xs text-slate-500">
            These services add to the existing plan. Staff permissions and branch restrictions still
            apply.
          </p>
        </section>
        <section className="space-y-3 border-t pt-4">
          <h4 className="text-sm font-black">Capacity overrides</h4>
          <div className="grid gap-3 sm:grid-cols-3">
            {number("max_branches", "Branches", "Blank uses the normal plan.")}
            {number("max_employees", "Staff seats", "Includes pending invitations.")}
            {number(
              "ai_monthly_tokens",
              "Covlo AI tokens / month",
              "Blank uses plan budget; 0 stops new AI usage.",
            )}
          </div>
        </section>
        <section className="space-y-3 border-t pt-4">
          <h4 className="text-sm font-black">Agreed service pricing</h4>
          <div className="grid gap-3 sm:grid-cols-2">
            {number(
              "price_tzs",
              "Agreed price (TZS)",
              "Agreement only. Saving does not record a payment or extend the subscription.",
            )}
            <Field label="Billing period">
              <select
                className={inputCls}
                value={draft.billing_period}
                onChange={(e) =>
                  update(
                    "billing_period",
                    e.target.value as EnterpriseConfiguration["billing_period"],
                  )
                }
              >
                <option value="annual">Annual</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom agreement</option>
              </select>
            </Field>
          </div>
        </section>
        <section className="space-y-3 border-t pt-4">
          <h4 className="text-sm font-black">Imports and product pricing</h4>
          <Field label="Stock template Code means">
            <select
              className={inputCls}
              value={draft.code_mode}
              onChange={(e) => update("code_mode", e.target.value as "sku" | "external")}
            >
              <option value="external">
                External system reference — review exact product matches
              </option>
              <option value="sku">Existing AfyaDawa product SKU</option>
            </select>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["retail_markup", "wholesale_markup"] as const).map((key) => (
              <Field
                key={key}
                label={
                  key === "retail_markup" ? "Default retail markup %" : "Default wholesale markup %"
                }
              >
                <input
                  type="number"
                  className={inputCls}
                  min="0"
                  max="100000"
                  step="0.0001"
                  value={draft[key]}
                  onChange={(e) => update(key, Number(e.target.value))}
                />
              </Field>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={draft.allow_price_override}
              onChange={(e) => update("allow_price_override", e.target.checked)}
            />
            Allow authorized staff to edit prices and markup percentages
          </label>
        </section>
        <Field label="Internal service notes">
          <textarea
            className={inputCls}
            maxLength={2000}
            rows={3}
            value={draft.note}
            onChange={(e) => update("note", e.target.value)}
          />
        </Field>
      </fieldset>
      {notice && (
        <p
          role={saved ? "status" : "alert"}
          className={`text-sm ${saved ? "text-emerald-700" : "text-red-700"}`}
        >
          {notice}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2 border-t pt-4">
        <button
          type="button"
          disabled={busy}
          className={ghostBtn}
          onClick={() => {
            setDraft(business.configuration ?? emptyEnterprise(business.id));
            setNotice("");
          }}
        >
          <RefreshCw className="size-4" />
          Reset draft
        </button>
        <button className={primaryBtn} disabled={busy}>
          <Save className="size-4" />
          {busy ? "Saving…" : "Save Enterprise configuration"}
        </button>
      </div>
    </form>
  );
}
