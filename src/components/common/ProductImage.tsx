import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Pill } from "lucide-react";
import { detectPublicProductImages } from "@/lib/public-product-images.functions";
import {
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
}: {
  product: ImageIdentity;
  src?: string | null | undefined;
  className?: string;
  showCredit?: boolean;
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
    enabled: visible && !src && product.name.trim().length >= 2,
    staleTime: 86400000,
    gcTime: 86400000,
    retry: false,
  });
  const image = src || lookup.data?.url;
  if (!image || image === failed)
    return (
      <span
        ref={host}
        className={`${className} flex items-center justify-center`}
        title={
          lookup.isFetching
            ? "Detecting product image…"
            : lookup.isError
              ? "Image lookup unavailable; retry from Detect missing images"
              : "No reliable public product image found"
        }
      >
        <Pill className="w-5 h-5 opacity-40" />
      </span>
    );
  return (
    <span ref={host} className={`${className} relative block`}>
      <img
        src={image}
        alt={product.name}
        className="w-full h-full object-contain"
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(image)}
      />
      {!src && lookup.data && showCredit && (
        <ImageCredit
          image={lookup.data}
          className="absolute bottom-0 left-0 right-0 truncate bg-white/90 text-[9px] text-blue-700 px-0.5"
        />
      )}
    </span>
  );
}
