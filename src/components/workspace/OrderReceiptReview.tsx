import { useRef, useState } from "react";
import { useMutation, useQuery } from '@tanstack/react-query';
import { useAuth } from '@/hooks/useAuth';
import { toast } from "sonner";
import { WholesaleService, type WholesaleOrder } from "@/lib/pharmacy-service";
import { suggestOrderReceivingPrices } from "@/lib/order-receiving-price.functions";
import { Modal, errorText, inputCls, primaryBtn } from "./ws-ui";

const CONDITIONS = ["good", "damaged", "missing", "wrong_product", "expired", "other"] as const;
export function OrderReceiptReview({
  order,
  onClose,
  onDone,
}: {
  order: WholesaleOrder;
  onClose: () => void;
  onDone: () => void;
}) {
  const [conditions, setConditions] = useState<Record<string, string>>({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const { user } = useAuth();
  const products = useQuery({ queryKey: ['order-receiving-products', user?.id, order.id], queryFn: () => WholesaleService.receivingProducts(order.id), enabled: !!user, retry: false, staleTime: 0 });
  const [prices, setPrices] = useState<Record<string, string>>({});
  const priceAdvice = useMutation({
    mutationFn: () => suggestOrderReceivingPrices({ data: { orderId: order.id } }),
  });
  const inFlight = useRef(false);
  const complete = order.items.length > 0 && order.items.every((i) => i.id && conditions[i.id]);
  const issues = order.items.filter((i) => conditions[i.id] && conditions[i.id] !== "good");
  const priceFor = (itemId: string) => prices[itemId] ?? String(products.data?.find(p => p.item_id === itemId)?.selling_price ?? '');
  const pricesValid = products.isSuccess && order.items.every(i => {
    const product = products.data.find(p => p.item_id === i.id);
    const value = priceFor(i.id);
    return !!product && (!product.is_new && !(i.id in prices) || value.trim() !== '' && Number(value) > 0 && Number.isFinite(Number(value)));
  });
  const canSubmit = complete && (issues.length ? !!note.trim() : order.status === "delivered" && pricesValid);
  const submit = async () => {
    if (!canSubmit || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    try {
      if (issues.length) {
        await WholesaleService.reportReceiptIssues(
          order.id,
          issues.map((i) => ({ item_id: i.id, condition: conditions[i.id]!, note: "" })),
          note.trim(),
        );
        toast.success("Delivery problems recorded. Stock receipt is on hold for resolution.");
      } else {
        await WholesaleService.confirmReceipt(
          order.id,
          order.items.map((i) => {
            const p = products.data!.find(p => p.item_id === i.id)!;
            const value = Number(priceFor(i.id));
            return { item_id: i.id, condition: 'good' as const, ...(p.is_new || i.id in prices && value !== p.selling_price ? { selling_price: value } : {}) };
          }),
          note.trim(),
        );
        toast.success(`Products received — stock added to ${order.branch_name}.`);
      }
      onDone();
      onClose();
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };
  return (
    <Modal
      contained
      title={`Review delivery · ${order.order_number}`}
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        <p className="mb-4 text-xs text-slate-500">
          Check every original product and its full ordered quantity. Problems place receipt on
          hold; they never add damaged or missing stock.
        </p>
        {products.isPending && <p role="status" className="text-xs text-slate-500">Matching products to your inventory…</p>}
        {products.isError && <p role="alert" className="text-xs text-red-700">{errorText(products.error)} <button className="underline" onClick={() => void products.refetch()}>Reload product matches</button></p>}
        {products.isSuccess && products.data.some((product) => product.is_new) && (
          <div className="mb-3 space-y-2">
            <button
              type="button"
              className={primaryBtn}
              disabled={priceAdvice.isPending}
              onClick={() => priceAdvice.mutate()}
            >
              {priceAdvice.isPending ? "Suggesting prices…" : "Suggest selling prices with AI"}
            </button>
            {priceAdvice.data?.error && <p role="status" className="text-xs text-amber-700">{priceAdvice.data.error}</p>}
            {priceAdvice.isError && <p role="alert" className="text-xs text-amber-700">{errorText(priceAdvice.error)} You can still enter prices manually.</p>}
          </div>
        )}
        <div className="space-y-3">
          {order.items.map((item) => (
            <div key={item.id} className="block rounded-xl border p-3 text-xs">
              <strong>{item.product_name}</strong>
              <span className="ml-2 text-slate-500">{item.quantity} units</span>
              {products.data?.filter(p => p.item_id === item.id).map(p => <div className="mt-2 space-y-2" key={p.item_id}>
                <p className={p.is_new ? 'text-blue-700' : 'text-emerald-700'}>{p.is_new ? 'New to your inventory — selling price required' : 'Matched existing inventory product — details loaded'}</p>
                {p.is_new && !p.can_set_price && <p className="text-amber-700">Ask an owner or authorized product manager to set the selling price before receiving this new product.</p>}
                <p className="text-slate-500">{[p.generic_name, p.strength, p.dosage_form, p.unit, p.packaging].filter(Boolean).join(' · ')}</p>
                {priceAdvice.data?.suggestions?.find((suggestion) => suggestion.item_id === p.item_id) && (() => {
                  const suggestion = priceAdvice.data?.suggestions?.find((entry) => entry.item_id === p.item_id)!;
                  return <div className="rounded-lg bg-violet-50 p-2 text-violet-900">
                    <p className="font-bold">AI suggestion · TZS {suggestion.selling_price.toLocaleString()} ({suggestion.markup_percent}% markup)</p>
                    <p className="mt-1">{suggestion.reason} Review the price before saving.</p>
                    <button type="button" className="mt-2 underline font-bold" disabled={busy} onClick={() => setPrices((current) => ({ ...current, [p.item_id]: String(suggestion.selling_price) }))}>Use suggested price</button>
                  </div>;
                })()}
                <label className="block font-bold">Selling price (TZS)<input aria-label={`Selling price for ${item.product_name}`} className={`${inputCls} mt-1`} type="number" min="0.01" step="0.01" value={priceFor(item.id)} readOnly={!p.can_set_price} disabled={busy} placeholder="Enter your retail selling price" onChange={e => setPrices(prev => ({ ...prev, [item.id]: e.target.value }))} /></label>
              </div>)}
              <select
                className={`${inputCls} mt-2`}
                aria-label={`Condition of ${item.product_name}`}
                value={conditions[item.id] ?? ""}
                disabled={busy}
                onChange={(e) => setConditions((c) => ({ ...c, [item.id]: e.target.value }))}
              >
                <option value="">Choose after checking the goods</option>
                {CONDITIONS.map((c) => (
                  <option key={c} value={c}>
                    {c === "good"
                      ? "Full quantity received in acceptable condition"
                      : c.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
        <label className="mt-4 block text-xs font-bold">
          {issues.length ? "Describe the delivery problem (required)" : "Receiving note (optional)"}
          <textarea
            className={`${inputCls} mt-2`}
            maxLength={4000}
            value={note}
            disabled={busy}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {order.status !== "delivered" && !issues.length && (
          <p className="mt-3 text-xs text-amber-700">
            The supplier must mark this order delivered before stock can be received. You can report
            a delivery problem now.
          </p>
        )}
      </div>
      <div className="shrink-0 border-t p-4">
        <button
          className={`${primaryBtn} w-full`}
          disabled={busy || !canSubmit}
          onClick={() => void submit()}
        >
          {busy
            ? "Saving…"
            : issues.length
              ? "Report problems & hold receipt"
              : "Confirm all products & add stock"}
        </button>
      </div>
    </Modal>
  );
}
