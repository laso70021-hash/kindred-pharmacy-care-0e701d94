import { useState } from "react";
import type { WsProduct } from "@/lib/pharmacy-types";
import { Modal, ghostBtn, inputCls } from "./ws-ui";

export function DeleteProductsDialog({
  products,
  busy,
  onCancel,
  onConfirm,
}: {
  products: WsProduct[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [confirmation, setConfirmation] = useState("");
  return (
    <Modal
      title={`Delete ${products.length} selected product${products.length === 1 ? "" : "s"}?`}
      contained
      onClose={() => {
        if (!busy) onCancel();
      }}
    >
      <div className="overflow-y-auto px-4 sm:px-5 py-4 space-y-4 text-sm">
        <p>
          This permanently removes the selected products from the business catalogue across all
          branches. It cannot be undone. Products with remaining stock or protected sales/purchase
          history will be kept.
        </p>
        <ul className="max-h-48 overflow-auto list-disc pl-5 space-y-1">
          {products.slice(0, 100).map((p) => (
            <li key={p.id}>
              {p.name}
              {p.sku ? ` · ${p.sku}` : ""}
            </li>
          ))}
        </ul>
        {products.length > 100 && <p>And {products.length - 100} more selected products.</p>}
        <label className="block font-semibold">
          Type DELETE to confirm
          <input
            aria-label="Type DELETE to confirm product deletion"
            className={`${inputCls} mt-1`}
            value={confirmation}
            disabled={busy}
            autoComplete="off"
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </label>
      </div>
      <div className="shrink-0 border-t border-slate-200 px-4 sm:px-5 py-3 flex justify-end gap-2">
        <button type="button" className={ghostBtn} disabled={busy} onClick={onCancel}>
          Cancel
        </button>
        <button
          type="button"
          className="px-4 py-2 rounded-xl bg-rose-600 text-white font-bold disabled:opacity-50"
          disabled={busy || confirmation !== "DELETE" || !products.length}
          onClick={onConfirm}
        >
          {busy
            ? "Deleting…"
            : `Permanently delete ${products.length} product${products.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </Modal>
  );
}
