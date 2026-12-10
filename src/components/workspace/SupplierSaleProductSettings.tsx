import { useState } from "react";
import { SupplierSalesService } from "@/lib/pharmacy-service";
import type { SupplierSaleProduct } from "@/lib/supplier-sales";
import { Field, Modal, errorText, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

export function SupplierSaleProductSettings({
  pharmacy,
  branch,
  product,
  onClose,
  onSaved,
}: {
  pharmacy: string;
  branch: string;
  product: SupplierSaleProduct;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [retail, setRetail] = useState(product.retail_price),
    [wholesale, setWholesale] = useState(product.wholesale_price),
    [tax, setTax] = useState(product.tax_rate),
    [inclusive, setInclusive] = useState(product.tax_inclusive),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      await SupplierSalesService.configureProduct(
        pharmacy,
        branch,
        product.id,
        retail,
        wholesale,
        tax,
        inclusive,
      );
      onSaved();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      title="Product prices & tax"
      contained
      onClose={() => {
        if (!busy) onClose();
      }}
    >
      <form
        className="flex flex-col min-h-0"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <div className="p-5 overflow-auto space-y-4">
          <h4 className="font-bold">{product.name}</h4>
          <p className="text-xs text-slate-600">
            Catalogue prices apply to future transactions. Retail price also applies to the existing
            POS. Issued invoices keep their original prices and tax.
          </p>
          <Field label="Retail price (TZS)">
            <input
              className={inputCls}
              type="number"
              min="0.01"
              step="0.01"
              required
              value={retail}
              onChange={(e) => setRetail(Number(e.target.value))}
            />
          </Field>
          <Field label="Wholesale price (TZS)">
            <input
              className={inputCls}
              type="number"
              min="0.01"
              step="0.01"
              required
              value={wholesale}
              onChange={(e) => setWholesale(Number(e.target.value))}
            />
          </Field>
          <Field label="Applicable product tax rate (%)">
            <input
              className={inputCls}
              type="number"
              min="0"
              max="100"
              step="0.001"
              required
              value={tax}
              onChange={(e) => setTax(Number(e.target.value))}
            />
          </Field>
          <label className="flex gap-2 text-sm">
            <input
              type="checkbox"
              checked={inclusive}
              onChange={(e) => setInclusive(e.target.checked)}
            />
            Prices include tax
          </label>
          {error && (
            <p role="alert" className="text-red-700">
              {error}
            </p>
          )}
        </div>
        <div className="border-t p-4 flex gap-2 justify-end shrink-0">
          <button type="button" className={ghostBtn} disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button className={primaryBtn} disabled={busy}>
            {busy ? "Saving…" : "Save catalogue settings"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
