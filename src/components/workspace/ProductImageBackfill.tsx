import { useMemo, useState } from "react";
import { ImagePlus, RefreshCw, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntryService } from "@/lib/pharmacy-service";
import type { EntryRow } from "@/lib/entry-model";
import { matchPhotosToRows } from "@/lib/import-photos";
import type { Workspace } from "@/lib/pharmacy-types";

type ProductRow = EntryRow & { id: string };

export function ProductImageBackfill({
  ws,
  products,
  loading,
  error,
  disabled,
  onRefresh,
}: {
  ws: Workspace;
  products: ProductRow[];
  loading: boolean;
  error: unknown;
  disabled: boolean;
  onRefresh: () => Promise<void>;
}) {
  const [files, setFiles] = useState<File[]>([]);
  const [applying, setApplying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [notice, setNotice] = useState("");
  const missing = products.filter((product) => !(product["image_url"] ?? "").trim());
  const matches = useMemo(() => {
    const matched = matchPhotosToRows(missing, files);
    return Array.from(matched, ([index, file]) => {
      const product = missing[index];
      return product ? { product, file } : null;
    }).filter((match): match is { product: ProductRow; file: File } => match !== null);
  }, [files, missing]);

  const selectPhotos = (selected: File[]) => {
    const valid = selected.filter(
      (file) =>
        file.size <= 5 * 1024 * 1024 &&
        ["image/jpeg", "image/png", "image/webp"].includes(file.type),
    );
    setFiles(valid);
    setProgress(0);
    setNotice(
      selected.length !== valid.length
        ? `${selected.length - valid.length} files ignored. Choose JPG, PNG or WebP images under 5 MB.`
        : "",
    );
  };

  const applyMatches = async () => {
    setApplying(true);
    setProgress(0);
    const failures: string[] = [];
    let saved = 0;
    for (let index = 0; index < matches.length; index++) {
      const match = matches[index];
      if (!match) {
        setProgress(index + 1);
        continue;
      }
      const { product, file } = match;
      try {
        await EntryService.photoIfMissing(ws.id, product.id, file);
        saved++;
      } catch (e) {
        failures.push(
          `${product["name"] || product.id}: ${e instanceof Error ? e.message : "Photo could not be saved"}`,
        );
      }
      setProgress(index + 1);
    }
    try {
      await onRefresh();
    } catch (e) {
      failures.push(`Catalog refresh failed: ${e instanceof Error ? e.message : "Unknown error"}`);
    }
    setNotice(
      `${saved} photos saved${failures.length ? `; ${failures.length} failed: ${failures.slice(0, 3).join("; ")}` : "."}`,
    );
    if (!failures.length) setFiles([]);
    setApplying(false);
  };

  return (
    <section className="space-y-3 rounded-lg border border-border p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-bold">
            <ImagePlus className="size-4" />
            Find photos for existing products
          </h3>
          <p className="text-sm text-muted-foreground">
            Scans products visible to your account. Select your own image files; unique SKU, barcode
            or exact product names are matched automatically. Existing photos are never replaced.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          disabled={loading || applying || disabled}
          onClick={() => void onRefresh()}
        >
          <RefreshCw />
          Scan catalog
        </Button>
      </div>
      {loading && (
        <p role="status" className="text-sm text-muted-foreground">
          Loading product catalog…
        </p>
      )}
      {error != null && (
        <p role="alert" className="text-sm text-destructive">
          Could not scan products: {error instanceof Error ? error.message : "Please retry."}
        </p>
      )}
      {!loading && !error && (
        <p role="status" className="text-sm text-muted-foreground">
          {missing.length} of {products.length} visible products have no photo.
        </p>
      )}
      {!loading && !error && missing.length > 0 && (
        <>
          <label className="flex items-center gap-3 border border-dashed border-border rounded-lg p-3 text-sm">
            <Upload />
            <span>Select product photos (JPG, PNG or WebP; up to 5 MB each)</span>
            <input
              aria-label="Upload product photos for existing products"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={applying || disabled}
              onChange={(event) => {
                selectPhotos(Array.from(event.target.files ?? []));
                event.target.value = "";
              }}
            />
          </label>
          {files.length > 0 && (
            <p className="text-sm text-muted-foreground">
              {matches.length} of {files.length} photos have a unique filename match.
            </p>
          )}
          {matches.length > 0 && (
            <>
              <ul className="max-h-40 space-y-1 overflow-auto text-sm">
                {matches.slice(0, 20).map(({ product, file }) => (
                  <li key={`${product.id}:${file.name}`}>
                    <span className="font-medium">{product["name"] || product["sku"]}</span> ←{" "}
                    {file.name}
                  </li>
                ))}
              </ul>
              {matches.length > 20 && (
                <p className="text-xs text-muted-foreground">
                  Showing first 20 of {matches.length} matches.
                </p>
              )}
              <Button
                type="button"
                disabled={applying || disabled}
                onClick={() => void applyMatches()}
              >
                {applying
                  ? `Saving ${progress}/${matches.length}…`
                  : `Apply ${matches.length} matched photos`}
              </Button>
            </>
          )}
          {files.length > 0 && matches.length === 0 && (
            <p role="status" className="text-sm text-muted-foreground">
              No unique filename matches. Rename files to a product’s unique SKU, barcode, or exact
              product name; ambiguous matches are skipped.
            </p>
          )}
        </>
      )}
      {notice && (
        <p role="status" className="text-sm font-semibold">
          {notice}
        </p>
      )}
    </section>
  );
}
