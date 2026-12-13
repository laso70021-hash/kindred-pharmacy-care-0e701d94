import { useState } from "react";
import { DEFAULT_PRODUCT_PHOTO } from "@/lib/public-product-images";

/** The till uses the signed catalogue photo or the app's local default, including offline. */
export function PosProductPhoto({
  product,
}: {
  product: { image_src?: string | null | undefined };
}) {
  const [failed, setFailed] = useState<string>();
  const url = product.image_src;
  const useDefault = !url || failed === url;
  return (
    <span className="till-photo" aria-hidden="true">
      <img
        src={useDefault ? DEFAULT_PRODUCT_PHOTO : url}
        className={useDefault ? "till-default-photo" : undefined}
        alt=""
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={useDefault ? undefined : () => setFailed(url)}
      />
    </span>
  );
}
