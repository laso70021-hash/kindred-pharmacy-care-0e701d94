import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { detectPublicProductImages } from "@/lib/public-product-images.functions";
import {
  DEFAULT_PRODUCT_PHOTO,
  publicImageQueryKey,
  type ImageIdentity,
  type PublicProductImage,
} from "@/lib/public-product-images";


function ImageCredit({ image, className }: { image: PublicProductImage; className: string }) {
  return (
    <a
      href={image.source}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => e.stopPropagation()}
      title={`Reference image · ${image.author} · ${image.license}. Packaging may differ.`}
      className={className}
    >
      {image.author} · {image.license}
    </a>
  );
}
/** Keep source links outside clickable product buttons. This subscribes without starting a lookup. */
export function ProductImageCredit({
  product,
  src,
}: {
  product: ImageIdentity;
  src?: string | null | undefined;
}) {
  const { data } = useQuery<PublicProductImage | null>({
    queryKey: publicImageQueryKey(product),
    enabled: false,
  });
  return !src && data ? (
    <ImageCredit image={data} className="block truncate text-[10px] text-blue-700 px-1" />
  ) : null;
}

/** Platform-wide fallback for both new and previously imported catalogue products. */
export function ProductImage({
  product,
  src,
  className = "w-full h-full",
  showCredit = true,
  discover = true,
}: {
  product: ImageIdentity;
  src?: string | null | undefined;
  className?: string;
  showCredit?: boolean;
  discover?: boolean;
}) {
  const detect = useServerFn(detectPublicProductImages);
  const host = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "160px" },
    );
    if (host.current) observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  const [failed, setFailed] = useState<string | null>(null);
  const lookup = useQuery({
    queryKey: publicImageQueryKey(product),
    queryFn: async () => {
      const [result] = await detect({
        data: {
          products: [
            { name: product.name, strength: product.strength, dosage_form: product.dosage_form },
          ],
        },
      });
      if (result?.error) throw new Error(result.error);
      return result?.image ?? null;
    },
    enabled: discover && visible && !src && product.name.trim().length >= 2,
    staleTime: 86400000,
    gcTime: 86400000,
    retry: false,
  });
  const candidate = src || (discover ? lookup.data?.url : undefined);
  const isDefault = !candidate || candidate === failed;
  const image = isDefault ? null : candidate;
  return (
    <span
      ref={host}
      className={`${className} relative block`}
      title={isDefault ? "No product photo" : undefined}
    >
      {<img
        src={image || DEFAULT_PRODUCT_PHOTO}
        alt={isDefault ? `Default product image for ${product.name}` : product.name}
        className="w-full h-full object-contain"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => {
          if (!isDefault) setFailed(image);
        }}
      />}
      {!isDefault && !src && lookup.data && showCredit && (
        <ImageCredit
          image={lookup.data}
          className="absolute bottom-0 left-0 right-0 truncate bg-white/90 text-[9px] text-blue-700 px-0.5"
        />
      )}
    </span>
  );
}
