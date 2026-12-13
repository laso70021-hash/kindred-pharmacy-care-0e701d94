import { DEFAULT_PRODUCT_PHOTO } from "@/lib/public-product-images";

/** Guide a branch with no stock to the real catalogue without adding demo sale items. */
export function PosEmptyCatalogue({
  wholesale = false,
  onOpen,
}: {
  wholesale?: boolean;
  onOpen?: (() => void) | undefined;
}) {
  return (
    <div className="flex flex-wrap items-center gap-4 p-5 rounded-xl border border-slate-200 bg-white">
      <img src={DEFAULT_PRODUCT_PHOTO} className="size-20 rounded-lg object-cover" alt="" />
      <div className="flex-1 min-w-40">
        <p className="text-sm font-semibold">
          {wholesale
            ? "No wholesale stock available in this branch."
            : "No products in this branch."}
        </p>
        <p className="mt-1 text-xs text-slate-500">
          {wholesale
            ? "Products appear here when stock is available for wholesale orders."
            : "Products appear here once stock is received in this branch."}
        </p>
        {onOpen && (
          <button
            type="button"
            className="mt-3 text-xs font-semibold text-violet-700 hover:underline"
            onClick={onOpen}
          >
            Open product catalogue
          </button>
        )}
      </div>
    </div>
  );
}
