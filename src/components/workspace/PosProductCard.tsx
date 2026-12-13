import { useId, type ReactNode } from "react";
import { formatNumber } from "@/lib/utils";
import { PosProductPhoto } from "./PosProductPhoto";

type CardProduct = {
  name: string;
  image_src?: string | null;
  generic_name: string | null;
  strength: string | null;
  dosage_form?: string | null;
};

/** The caller supplies the price and available units for the selected branch and sale type. */
export function PosProductCard({
  product,
  price,
  stock,
  lowStock = false,
  disabled = false,
  badges,
  expiry,
  onAdd,
}: {
  product: CardProduct;
  price: number;
  stock: number;
  lowStock?: boolean;
  disabled?: boolean;
  badges?: ReactNode;
  expiry?: string;
  onAdd: () => void;
}) {
  const detailsId = useId();
  const { name, generic_name, strength, dosage_form } = product;
  const detail = [generic_name, dosage_form]
    .filter((value) => value && !name.toLowerCase().includes(value.toLowerCase()))
    .join(" · ");
  return (
    <button
      type="button"
      className="till-card"
      aria-label={`Add ${name}`}
      aria-describedby={detailsId}
      title={[name, strength, detail].filter(Boolean).join(" · ")}
      disabled={disabled || stock <= 0}
      onClick={onAdd}
    >
      <PosProductPhoto product={product} />
      <span className="till-card-details" id={detailsId}>
        <strong>
          {name}
          {strength && !name.includes(strength) ? ` ${strength}` : ""}
        </strong>
        {detail && <small>{detail}</small>}
        <b>TZS {formatNumber(price)}</b>
        <span
          className={
            stock <= 0 ? "text-rose-700" : lowStock ? "text-amber-700" : "text-emerald-700"
          }
        >
          {stock > 0 ? `Stock: ${formatNumber(stock)}` : "Out of stock"}
        </span>
        {expiry && <small className="till-expiry">{expiry}</small>}
      </span>
      {badges && <span className="till-badges">{badges}</span>}
    </button>
  );
}
