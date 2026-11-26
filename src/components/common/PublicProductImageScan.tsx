import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ScanSearch, Square } from "lucide-react";
import { Button } from "@/components/ui/button";
import { detectPublicProductImages } from "@/lib/public-product-images.functions";
import {
  imageIdentityKey,
  imageQuery,
  publicImageQueryKey,
  type ImageIdentity,
  type PublicProductImage,
} from "@/lib/public-product-images";

type ScanProduct = ImageIdentity & {
  image_src?: string | null | undefined;
  image_path?: string | null | undefined;
  image_url?: string | null | undefined;
};
export function PublicProductImageScan({
  products,
  disabled = false,
}: {
  products: ScanProduct[];
  disabled?: boolean;
}) {
  const qc = useQueryClient(),
    detect = useServerFn(detectPublicProductImages);
  const cancelled = useRef(false),
    mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [unmatched, setUnmatched] = useState<ScanProduct[]>([]);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      cancelled.current = true;
    };
  }, []);
  const run = async () => {
    cancelled.current = false;
    setBusy(true);
    setUnmatched([]);
    const unique = [
      ...new Map(
        products
          .filter((p) => !p.image_src && !p.image_path && !p.image_url && p.name.trim().length >= 2)
          .map((p) => [imageIdentityKey(p), p]),
      ).values(),
    ];
    let checked = 0,
      matched = 0,
      failed = 0;
    const missing: ScanProduct[] = [];
    try {
      for (let start = 0; start < unique.length && !cancelled.current; start += 5) {
        const chunk = unique.slice(start, start + 5);
        const needs = chunk.filter((p) => {
          const state = qc.getQueryState(publicImageQueryKey(p));
          return state?.status !== "success" || state.dataUpdatedAt < Date.now() - 86400000;
        });
        if (needs.length) {
          const results = await detect({
            data: {
              products: needs.map((p) => ({
                name: p.name,
                strength: p.strength,
                dosage_form: p.dosage_form,
              })),
            },
          });
          const retryAfter = Math.max(0, ...results.map((r) => r.retryAfterMs ?? 0));
          if (retryAfter) {
            const until = Date.now() + retryAfter;
            while (Date.now() < until && !cancelled.current) {
              if (mounted.current)
                setStatus(
                  `Checked ${checked}/${unique.length}. Continuing automatically in ${Math.ceil((until - Date.now()) / 1000)} seconds…`,
                );
              await new Promise((resolve) =>
                setTimeout(resolve, Math.min(1000, until - Date.now())),
              );
            }
            start -= 5;
            continue;
          }
          results.forEach((r, i) => {
            const p = needs[i];
            if (!p) return;
            if (r.error) failed++;
            else qc.setQueryData(publicImageQueryKey(p), r.image);
          });
        }
        for (const p of chunk) {
          const value = qc.getQueryData<PublicProductImage | null>(publicImageQueryKey(p));
          if (value) matched++;
          else if (value === null) missing.push(p);
        }
        checked += chunk.length;
        if (mounted.current) {
          setStatus(
            `Checked ${checked}/${unique.length} identities · ${matched} images found · ${missing.length} unmatched · ${failed} unavailable`,
          );
          setUnmatched([...missing]);
        }
      }
      if (mounted.current)
        setStatus(
          `${cancelled.current ? "Stopped. " : ""}Checked ${checked}/${unique.length} identities · ${matched} images found · ${missing.length} unmatched · ${failed} unavailable. Existing photos preserved.`,
        );
    } catch (error) {
      if (mounted.current)
        setStatus(
          `${checked}/${unique.length} checked. ${error instanceof Error ? error.message : "Image lookup failed."} Run again to resume uncached products.`,
        );
    } finally {
      if (mounted.current) setBusy(false);
    }
  };
  return (
    <section className="rounded-lg border border-border p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
          disabled={disabled || busy || !products.length}
          onClick={() => void run()}
        >
          <ScanSearch />
          Detect missing images for all loaded products
        </Button>
        {busy && (
          <Button
            variant="outline"
            onClick={() => {
              cancelled.current = true;
              setStatus("Stopping after the current lookup…");
            }}
          >
            <Square />
            Stop
          </Button>
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        Automatic public image detection is enabled for every account when products appear. Scan the
        full loaded catalog, including earlier imports. Only matching licensed product photos are
        displayed, with source credits; packaging may differ. Uploaded photos take priority.
      </p>
      {status && (
        <p role="status" className="text-sm">
          {status}
        </p>
      )}
      {unmatched.length > 0 && (
        <details>
          <summary className="text-sm cursor-pointer">
            Review unmatched products ({unmatched.length})
          </summary>
          <p className="text-xs text-muted-foreground">
            Search for an original manufacturer photo, then upload a verified image you can use.
            Search results are not attached automatically.
          </p>
          <ul className="max-h-48 overflow-auto text-xs space-y-2 mt-2">
            {unmatched.map((p) => (
              <li key={imageIdentityKey(p)}>
                {imageQuery(p)} ·{" "}
                <a
                  className="text-blue-600 underline"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.google.com/search?tbm=isch&q=${encodeURIComponent(imageQuery(p) + " manufacturer packaging")}`}
                >
                  Google Images
                </a>{" "}
                ·{" "}
                <a
                  className="text-blue-600 underline"
                  target="_blank"
                  rel="noreferrer"
                  href={`https://www.bing.com/images/search?q=${encodeURIComponent(imageQuery(p) + " manufacturer packaging")}`}
                >
                  Bing Images
                </a>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
