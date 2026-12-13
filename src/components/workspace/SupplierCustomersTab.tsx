import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { SupplierSalesService, WholesaleService } from "@/lib/pharmacy-service";
import type { Workspace } from "@/lib/pharmacy-types";
import type { SupplierCustomer } from "@/lib/supplier-sales";
import { hasPermission } from "@/lib/access";
import { formatNumber } from "@/lib/utils";
import {
  Field,
  Modal,
  SectionHeader,
  cardCls,
  errorText,
  ghostBtn,
  inputCls,
  primaryBtn,
} from "./ws-ui";
import { SupplierSalesTracking } from "./SupplierSalesTracking";

export function SupplierCustomersTab({
  ws,
  initial = "all",
  initialCustomerId,
  onViewOrder,
  onStatement,
}: {
  ws: Workspace;
  initial?: "all" | "add" | "connected" | "external";
  initialCustomerId?: string | undefined;
  onViewOrder?: (id: string) => void;
  onStatement?: (id: string) => void;
}) {
  const qc = useQueryClient();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<SupplierCustomer | null | undefined>(
    initial === "add" ? null : undefined,
  );
  const [selectedId, setSelectedId] = useState<string | undefined>(initialCustomerId);
  const query = useQuery({
    queryKey: ["supplier-customers", ws.id, ws.access?.revision],
    queryFn: () => SupplierSalesService.customers(ws.id),
    refetchInterval: 15000,
  });
  const shown = (query.data ?? []).filter(
    (c) =>
      (initial !== "connected" || !!c.connected_pharmacy_id) &&
      (initial !== "external" || !c.connected_pharmacy_id) &&
      `${c.full_name} ${c.phone ?? ""} ${c.email ?? ""} ${c.address ?? ""} ${c.business_kind}`
        .toLowerCase()
        .includes(search.toLowerCase()),
  );
  const selected = query.data?.find((c) => c.id === selectedId);
  const editable =
    hasPermission(ws, "crm.manage", null, true) && hasPermission(ws, "sales.create", null, true);
  return (
    <div className="space-y-4">
      <SectionHeader
        title="Customers"
        subtitle="Customer contacts, verified pharmacy connections and invoice balances"
        action={
          editable ? (
            <button className={primaryBtn} onClick={() => setEditing(null)}>
              + Add customer
            </button>
          ) : undefined
        }
      />
      {query.isError ? (
        <p role="alert">
          {errorText(query.error)}{" "}
          <button className={ghostBtn} onClick={() => void query.refetch()}>
            Reload customers
          </button>
        </p>
      ) : query.isPending ? (
        <p role="status">Loading customers…</p>
      ) : (
        <>
          <div className="grid sm:grid-cols-3 gap-3">
            {[
              ["Total customers", query.data.length],
              ["Connected pharmacies", query.data.filter((c) => c.connected_pharmacy_id).length],
              ["External customers", query.data.filter((c) => !c.connected_pharmacy_id).length],
            ].map(([label, value]) => (
              <div key={label} className={`${cardCls} p-4`}>
                <p className="text-xs text-slate-500">{label}</p>
                <b className="text-2xl">{value}</b>
              </div>
            ))}
          </div>
          <input
            aria-label="Search customers"
            placeholder="Search customer name, phone or email"
            className={inputCls}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className={`${cardCls} overflow-auto`}>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left bg-slate-50">
                  {["Customer", "Connection", "Phone", "Outstanding", ""].map((s, i) => (
                    <th key={i} className="p-3">
                      {s}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((c) => (
                  <tr key={c.id} className="border-t">
                    <td className="p-3">
                      <b>{c.full_name}</b>
                      <p className="text-xs text-slate-500">
                        {c.business_kind}
                        {!c.is_active ? " · inactive" : ""}
                      </p>
                    </td>
                    <td className="p-3">
                      {c.connected_pharmacy_id ? "Connected pharmacy" : "External customer"}
                    </td>
                    <td className="p-3">{c.phone}</td>
                    <td className="p-3">TZS {formatNumber(c.outstanding)}</td>
                    <td className="p-3">
                      <button className={ghostBtn} onClick={() => setSelectedId(c.id)}>
                        View customer
                      </button>
                      {onStatement && hasPermission(ws, "finance.reconcile", null) && (
                        <button className={ghostBtn} onClick={() => onStatement(c.id)}>
                          Statement
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && <p className="p-6 text-sm">No matching customers.</p>}
          </div>
        </>
      )}
      {editing !== undefined && (
        <SupplierCustomerForm
          ws={ws}
          customer={editing}
          onClose={() => setEditing(undefined)}
          onSaved={() => {
            setEditing(undefined);
            void qc.invalidateQueries({ queryKey: ["supplier-customers", ws.id] });
          }}
        />
      )}
      {selected && (
        <div className={`${cardCls} p-4 space-y-4`}>
          <div className="flex flex-wrap justify-between gap-2">
            <div>
              <h3 className="font-bold">{selected.full_name}</h3>
              <p className="text-sm">
                {selected.phone} · {selected.email} · {selected.address}
              </p>
            </div>
            <div className="flex gap-2">
              {editable && (
                <button className={ghostBtn} onClick={() => setEditing(selected)}>
                  Edit customer
                </button>
              )}
              <button className={ghostBtn} onClick={() => setSelectedId(undefined)}>
                Close profile
              </button>
            </div>
          </div>
          <div className="grid sm:grid-cols-3 gap-3 text-sm">
            <p>
              Credit limit <b>TZS {formatNumber(selected.credit_limit)}</b>
            </p>
            <p>
              Available credit{" "}
              <b>TZS {formatNumber(Math.max(0, selected.credit_limit - selected.committed))}</b>
            </p>
            <p>
              Overdue <b>TZS {formatNumber(selected.overdue)}</b>
            </p>
          </div>
          <SupplierCustomerOrderHistory ws={ws} customer={selected} onViewOrder={onViewOrder} />
          <h4 className="font-bold">Manual sale invoices &amp; payments</h4>
          <SupplierSalesTracking ws={ws} customerId={selected.id} />
        </div>
      )}
    </div>
  );
}

export function SupplierCustomerForm({
  ws,
  customer,
  onClose,
  onSaved,
}: {
  ws: Workspace;
  customer: SupplierCustomer | null;
  onClose: () => void;
  onSaved: (id: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [lookup, setLookup] = useState("");
  const [moreOptions, setMoreOptions] = useState(false);
  const optionsId = useId();
  const [values, setValues] = useState({
    name: customer?.full_name ?? "",
    phone: customer?.phone ?? "",
    email: customer?.email ?? "",
    address: customer?.address ?? "",
    tin: customer?.tin ?? "",
    kind: customer?.business_kind ?? "pharmacy",
    connected_id: customer?.connected_pharmacy_id ?? "",
    receiving_branch_id: customer?.receiving_branch_id ?? "",
    price_category: customer?.price_category ?? "wholesale",
    credit_limit: customer?.credit_limit ?? 0,
    grace_days: customer?.grace_days ?? 21,
    active: customer?.is_active ?? true,
  });
  const canFinance = hasPermission(ws, "finance.reconcile", null, true);
  const directory = useQuery({
    queryKey: ["supplier-customer-directory", ws.id],
    queryFn: () => WholesaleService.customers(ws.id),
    enabled: moreOptions,
  });
  const options = (directory.data ?? []).filter(
    (p) =>
      (!customer?.connected_pharmacy_id || p.business_id === customer.connected_pharmacy_id) &&
      p.business_name.toLowerCase().includes(lookup.toLowerCase()),
  );
  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const id = await SupplierSalesService.saveCustomer(ws.id, customer?.id ?? null, values);
      toast.success("Customer saved");
      onSaved(id);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title={customer ? "Edit customer" : "Add customer"}
      contained
      compact
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="flex flex-col min-h-0"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={busy} className="p-4 sm:p-5 overflow-auto min-h-0 min-w-0 space-y-3">
          {(
            [
              ["name", "Name"],
              ["email", "Email"],
              ["phone", "Phone"],
              ["address", "Address"],
              ["tin", "TIN"],
            ] as const
          ).map(([key, label]) => (
            <label
              key={key}
              className="grid gap-1.5 sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-center sm:gap-4"
            >
              <span className="text-sm text-slate-600">
                {label}
                {(key === "name" || key === "phone") && (
                  <span className="text-rose-600" aria-hidden="true">
                    {" "}
                    *
                  </span>
                )}
              </span>
              <input
                required={key === "name" || key === "phone"}
                type={key === "email" ? "email" : key === "phone" ? "tel" : "text"}
                autoComplete={
                  key === "tin"
                    ? "off"
                    : key === "phone"
                      ? "tel"
                      : key === "address"
                        ? "street-address"
                        : key
                }
                className={inputCls}
                value={values[key]}
                maxLength={key === "address" ? 1000 : key === "phone" ? 50 : 200}
                onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
              />
            </label>
          ))}
          <label className="grid gap-1.5 sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-center sm:gap-4">
            <span className="text-sm text-slate-600">Credit limit (TZS)</span>
            <input
              className={inputCls}
              disabled={!canFinance}
              type="number"
              min="0"
              step="0.01"
              required
              value={values.credit_limit}
              onChange={(e) => setValues((v) => ({ ...v, credit_limit: Number(e.target.value) }))}
            />
          </label>
          <button
            type="button"
            className="flex items-center gap-2 text-sm font-semibold text-blue-700 py-2"
            aria-expanded={moreOptions}
            aria-controls={optionsId}
            onClick={() => setMoreOptions((open) => !open)}
          >
            More options
            <ChevronDown
              aria-hidden="true"
              className={`h-4 w-4 ${moreOptions ? "rotate-180" : ""}`}
            />
          </button>
          {moreOptions && (
            <div id={optionsId} className="border-t pt-4 space-y-4">
              {directory.isError ? (
                <p role="alert">{errorText(directory.error)}</p>
              ) : directory.isPending ? (
                <p>Loading registered businesses…</p>
              ) : (
                <>
                  <Field label="Find registered business">
                    <input
                      className={inputCls}
                      value={lookup}
                      onChange={(e) => setLookup(e.target.value)}
                      placeholder="Search business name"
                    />
                  </Field>
                  <Field label="Business connection">
                    <select
                      disabled={busy || directory.isPending}
                      className={inputCls}
                      value={
                        values.connected_id
                          ? `${values.connected_id}:${values.receiving_branch_id}`
                          : ""
                      }
                      onChange={(e) => {
                        const [id = "", branch = ""] = e.target.value.split(":");
                        const entry = directory.data?.find(
                          (x) => x.business_id === id && x.branch_id === branch,
                        );
                        setValues((v) => ({
                          ...v,
                          connected_id: id,
                          receiving_branch_id: branch,
                          name: entry?.business_name ?? v.name,
                        }));
                      }}
                    >
                      {!customer?.connected_pharmacy_id && (
                        <option value="">External customer</option>
                      )}
                      {options.map((p) => (
                        <option key={p.branch_id} value={`${p.business_id}:${p.branch_id}`}>
                          {p.business_name} · {p.branch_name}
                        </option>
                      ))}
                    </select>
                  </Field>
                </>
              )}
              <div className="grid sm:grid-cols-2 gap-4">
                <Field label="Customer type">
                  <select
                    className={inputCls}
                    value={values.kind}
                    onChange={(e) => setValues((v) => ({ ...v, kind: e.target.value }))}
                  >
                    {["pharmacy", "hospital", "clinic", "dispensary", "individual", "other"].map(
                      (k) => (
                        <option key={k}>{k}</option>
                      ),
                    )}
                  </select>
                </Field>
                <Field label="Default price category">
                  <select
                    className={inputCls}
                    value={values.price_category}
                    onChange={(e) =>
                      setValues((v) => ({
                        ...v,
                        price_category: e.target.value as "retail" | "wholesale",
                      }))
                    }
                  >
                    <option value="wholesale">Wholesale</option>
                    <option value="retail">Retail</option>
                  </select>
                </Field>
                <Field label="Default grace period (days)">
                  <input
                    className={inputCls}
                    type="number"
                    min="0"
                    max="365"
                    value={values.grace_days}
                    onChange={(e) =>
                      setValues((v) => ({ ...v, grace_days: Number(e.target.value) }))
                    }
                  />
                </Field>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={values.active}
                    onChange={(e) => setValues((v) => ({ ...v, active: e.target.checked }))}
                  />
                  Active customer
                </label>
              </div>
            </div>
          )}
          {error && (
            <p role="alert" className="text-red-700 text-sm">
              {error}
            </p>
          )}
        </fieldset>
        <div className="p-4 border-t flex gap-2 justify-end shrink-0">
          <button type="button" className={ghostBtn} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryBtn} disabled={busy}>
            {busy ? "Saving…" : "Save customer"}
          </button>
        </div>
      </form>
    </Modal>
  );
}

function SupplierCustomerOrderHistory({
  ws,
  customer,
  onViewOrder,
}: {
  ws: Workspace;
  customer: SupplierCustomer;
  onViewOrder?: ((id: string) => void) | undefined;
}) {
  const allowed =
    hasPermission(ws, "procurement.view", null) && hasPermission(ws, "prices.selling", null);
  const query = useQuery({
    queryKey: ["wholesale", ws.id, "supplier", null, ws.access?.revision],
    queryFn: () => WholesaleService.orders(ws.id, "supplier", null),
    enabled: allowed,
    refetchInterval: 15000,
  });
  if (!allowed) return null;
  const orders = (query.data ?? []).filter(
    (o) =>
      o.supplier_customer_id === customer.id ||
      (!!customer.connected_pharmacy_id && o.buyer_pharmacy_id === customer.connected_pharmacy_id),
  );
  return (
    <section className="space-y-2">
      <h4 className="font-bold">Order history</h4>
      {query.isPending ? (
        <p>Loading customer orders…</p>
      ) : query.isError ? (
        <p role="alert">{errorText(query.error)}</p>
      ) : orders.length ? (
        <div className="overflow-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                {["Order", "Created", "Status", "Total", ""].map((h, i) => (
                  <th className="p-2 text-left" key={i}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => (
                <tr className="border-t" key={o.id}>
                  <td className="p-2 font-bold">{o.order_number}</td>
                  <td className="p-2">{new Date(o.created_at).toLocaleDateString("en-GB")}</td>
                  <td className="p-2">{o.status.replaceAll("_", " ")}</td>
                  <td className="p-2">TZS {formatNumber(o.total_amount)}</td>
                  <td className="p-2">
                    {onViewOrder && (
                      <button className={ghostBtn} onClick={() => onViewOrder(o.id)}>
                        View order &amp; transportation
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-sm">No orders recorded for this customer.</p>
      )}
    </section>
  );
}
