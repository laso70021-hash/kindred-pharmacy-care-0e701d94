import { useState, useEffect, useRef } from "react";
import type { WsProduct } from "@/lib/pharmacy-types";
import { Modal, ghostBtn, inputCls } from "./ws-ui";

export function DeleteProductsDialog({
  products,
  busy,
  onCancel,
  onConfirm,
  onPreview,
}: {
  products: WsProduct[];
  busy: boolean;
  onCancel: () => void;
  onConfirm: (removeUnusedStock: boolean) => void;
  onPreview?: (
    removeUnusedStock: boolean,
  ) => Promise<{ deleted: number; kept: number; reasons?: Record<string, number> }>;
}) {
  const [confirmation, setConfirmation] = useState("");
  const [removeUnusedStock, setRemoveUnusedStock] = useState(false);
  const [preview, setPreview] = useState<{
    deleted: number;
    kept: number;
    reasons?: Record<string, number>;
  } | null>(null);
  const [checking, setChecking] = useState(!!onPreview);
  const [error, setError] = useState("");
  const previewFn = useRef(onPreview);
  previewFn.current = onPreview;
  useEffect(() => {
    if (!previewFn.current) return;
    let current = true;
    setChecking(true);
    setError("");
    setPreview(null);
    previewFn
      .current(removeUnusedStock)
      .then((r) => {
        if (current) setPreview(r);
      })
      .catch((e) => {
        if (current) setError(e instanceof Error ? e.message : "Could not check deletion");
      })
      .finally(() => {
        if (current) setChecking(false);
      });
    return () => {
      current = false;
    };
  }, [removeUnusedStock, products]);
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
          branches. It cannot be undone. By default, products with remaining stock or protected
          sales/purchase history will be kept.
        </p>
        <label className="flex items-start gap-2">
          <input
            type="checkbox"
            checked={removeUnusedStock}
            disabled={busy}
            onChange={(e) => {
              setRemoveUnusedStock(e.target.checked);
              setConfirmation("");
            }}
          />
          <span>
            Also remove unused opening stock from reviewed imports. Sold, transferred, reserved or
            otherwise used products remain protected. Removed import records are archived for audit.
          </span>
        </label>
        {checking && <p role="status">Checking stock, history and branch access…</p>}
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        {preview && (
          <div role="status" className="rounded-lg border p-3">
            <p>
              {preview.deleted} eligible for deletion; {preview.kept} protected.
            </p>
            {!!preview.reasons?.["stock"] && (
              <p>
                Selected products still have stock. Enable unused opening-stock removal above to
                check whether it can be safely removed.
              </p>
            )}
            {!!preview.reasons?.["history"] && (
              <p>
                Products with used stock, operational history or other protected records will be
                kept.
              </p>
            )}
            {!!preview.reasons?.["other_branch"] && (
              <p>Some products have stock in another branch and will be kept.</p>
            )}
          </div>
        )}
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
          disabled={
            busy ||
            checking ||
            !!error ||
            (onPreview && (!preview || preview.deleted === 0)) ||
            confirmation !== "DELETE" ||
            !products.length
          }
          onClick={() => onConfirm(removeUnusedStock)}
        >
          {busy
            ? "Deleting…"
            : `Permanently delete ${products.length} product${products.length === 1 ? "" : "s"}`}
        </button>
      </div>
    </Modal>
  );
}
