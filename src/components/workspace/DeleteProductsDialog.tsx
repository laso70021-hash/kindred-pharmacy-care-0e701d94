import { useState, useEffect, useRef } from "react";
import type { WsProduct } from "@/lib/pharmacy-types";
import { Modal, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

export function DeleteProductsDialog({
  products,
  busy,
  canRemoveUnusedStock = true,
  onCancel,
  onConfirm,
  onPreview,
}: {
  products: WsProduct[];
  busy: boolean;
  canRemoveUnusedStock?: boolean;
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
  const [reviewVersion, setReviewVersion] = useState(0);
  const previewFn = useRef(onPreview);
  previewFn.current = onPreview;
  useEffect(() => {
    if (!canRemoveUnusedStock && removeUnusedStock) {
      setRemoveUnusedStock(false);
      setConfirmation("");
    }
  }, [canRemoveUnusedStock, removeUnusedStock]);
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
  }, [canRemoveUnusedStock, removeUnusedStock, products, reviewVersion]);
  const confirmed = confirmation.trim() === "DELETE";
  const nextStep = busy
    ? "Deleting selected inventory. Wait for the result before closing this window."
    : checking
      ? "Checking eligibility. Deletion becomes available when the review finishes."
      : error
        ? "The review failed. Retry the check before deleting."
        : onPreview && preview?.deleted === 0
          ? !removeUnusedStock && preview.reasons?.["stock"]
            ? canRemoveUnusedStock
              ? "Stock is still attached. Use Review unused imported stock to check it for removal."
              : "Stock is still attached. Inventory adjustment permission is required to remove it."
            : "None of the selected products can be deleted. Their stock, history or branch access is protected."
          : !confirmed
            ? "Type DELETE in the confirmation field to enable the delete button."
            : "Ready. The delete button will remove only the eligible products shown in the review.";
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
        {canRemoveUnusedStock && (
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
              otherwise used products remain protected. Removed import records are archived for
              audit.
            </span>
          </label>
        )}
        {checking && <p role="status">Checking stock, history and branch access…</p>}
        {error && (
          <div role="alert" className="text-red-700 space-y-2">
            <p>{error}</p>
            <button
              type="button"
              className={ghostBtn}
              disabled={busy || checking}
              onClick={() => setReviewVersion((v) => v + 1)}
            >
              Retry eligibility check
            </button>
          </div>
        )}
        {preview && (
          <div role="status" className="rounded-lg border p-3">
            <p>
              {preview.deleted} eligible for deletion; {preview.kept} protected.
            </p>
            {!!preview.reasons?.["stock"] && (
              <div className="mt-2 space-y-2">
                <p>
                  Selected products still have stock. Review unused imported stock to check whether
                  it can be safely removed.
                </p>
                {!removeUnusedStock && canRemoveUnusedStock && (
                  <button
                    type="button"
                    className={primaryBtn}
                    disabled={busy || checking}
                    onClick={() => {
                      setRemoveUnusedStock(true);
                      setConfirmation("");
                    }}
                  >
                    Review unused imported stock
                  </button>
                )}
              </div>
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
            aria-describedby="product-deletion-next-step"
            onChange={(e) => setConfirmation(e.target.value)}
          />
        </label>
      </div>
      <div className="shrink-0 border-t border-slate-200 px-4 sm:px-5 py-3 space-y-3">
        <p id="product-deletion-next-step" role="status" className="text-sm font-medium">
          {nextStep}
        </p>
        <div className="flex justify-end gap-2">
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
              !confirmed ||
              !products.length
            }
            onClick={() => onConfirm(removeUnusedStock)}
            aria-describedby="product-deletion-next-step"
          >
            {busy
              ? "Deleting…"
              : checking
                ? "Checking eligibility…"
                : `Permanently delete ${products.length} product${products.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </Modal>
  );
}
