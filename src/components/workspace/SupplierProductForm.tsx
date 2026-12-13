import { useId, useRef, useState, type FormEvent } from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  ENTRY_MODELS,
  blankEntry,
  validateEntries,
  type EntryReferences,
  type EntryRow,
} from "@/lib/entry-model";
import { Modal, ghostBtn, inputCls, primaryBtn } from "./ws-ui";

export const SUPPLIER_PRODUCT_CATEGORIES = [
  "COSMETICS",
  "MEDICINES",
  "NON PHARMACEUTICALS",
] as const;
export function supplierCategoryChoices(references: EntryReferences, current = "") {
  const choices = [...(references["category_name"] ?? [])];
  for (const value of [...SUPPLIER_PRODUCT_CATEGORIES, current].filter(Boolean))
    if (!choices.some((c) => c.value.trim().toLowerCase() === value.trim().toLowerCase()))
      choices.push({ value, label: value });
  return choices;
}

/** Five visible fields, shared by the supplier catalogue and its custom workspace. */
export function SupplierProductBasics({
  row,
  references,
  onChange,
}: {
  row: EntryRow;
  references: EntryReferences;
  onChange: (key: string, value: string) => void;
}) {
  const id = useId();
  const [categoryOpen, setCategoryOpen] = useState(false);
  const categories = supplierCategoryChoices(references, row["category_name"]);
  const label = (text: string, required = false) => (
    <span className="text-sm text-slate-600 sm:text-right">
      {text}
      {required && (
        <span aria-hidden="true" className="text-rose-600">
          {" "}
          *
        </span>
      )}
    </span>
  );
  const rowCls = "grid gap-2 sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-center sm:gap-6";
  const controlCls = `${inputCls} min-h-12 rounded-lg bg-slate-50`;
  return (
    <div className="space-y-5">
      <label className={rowCls}>
        {label("Name", true)}
        <input
          required
          maxLength={300}
          autoComplete="off"
          className={controlCls}
          value={row["name"] ?? ""}
          onChange={(e) => onChange("name", e.target.value)}
        />
      </label>
      <label className={rowCls}>
        {label("Barcode")}
        <input
          autoComplete="off"
          className={controlCls}
          value={row["barcode"] ?? ""}
          onChange={(e) => onChange("barcode", e.target.value)}
        />
      </label>
      <div className={rowCls}>
        <span id={`${id}-category`} className="sm:text-right">
          {label("Category", true)}
        </span>
        <Popover open={categoryOpen} onOpenChange={setCategoryOpen}>
          <PopoverTrigger asChild>
            <button
              type="button"
              role="combobox"
              aria-labelledby={`${id}-category`}
              aria-required="true"
              aria-expanded={categoryOpen}
              className={`${controlCls} flex items-center justify-between gap-2 text-left`}
            >
              <span className="truncate">
                {categories.find((c) => c.value === row["category_name"])?.label ||
                  "Select Category"}
              </span>
              <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-slate-500" />
            </button>
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
            <Command>
              <CommandInput aria-label="Search categories" placeholder="Search categories…" />
              <CommandList>
                <CommandEmpty>No categories found.</CommandEmpty>
                {categories.map((c) => (
                  <CommandItem
                    key={c.value}
                    value={c.value}
                    onSelect={() => {
                      onChange("category_name", c.value);
                      setCategoryOpen(false);
                    }}
                  >
                    <Check
                      aria-hidden="true"
                      className={`mr-2 size-4 ${c.value === row["category_name"] ? "opacity-100" : "opacity-0"}`}
                    />
                    {c.label}
                  </CommandItem>
                ))}
              </CommandList>
            </Command>
          </PopoverContent>
        </Popover>
      </div>
      <label className={rowCls}>
        {label("Type", true)}
        <select
          required
          className={controlCls}
          value={row["product_type"] || "Stockable"}
          onChange={(e) => onChange("product_type", e.target.value)}
        >
          <option value="Stockable">Stockable</option>
          <option value="Service">Service</option>
        </select>
      </label>
      <label className={rowCls}>
        {label("Min. Stock")}
        <input
          type="number"
          min="0"
          step="1"
          className={controlCls}
          value={row["min_stock_level"] ?? ""}
          onChange={(e) => onChange("min_stock_level", e.target.value)}
        />
      </label>
    </div>
  );
}

const basicKeys = new Set(["name", "barcode", "category_name", "min_stock_level"]);
const stockKeys = new Set(["quantity", "branch_code", "batch_number", "expiry_date"]);
export function SupplierProductForm({
  initial,
  references,
  existing = [],
  onClose,
  onSave,
}: {
  initial?: EntryRow | undefined;
  references: EntryReferences;
  existing?: EntryRow[] | undefined;
  onClose: () => void;
  onSave: (row: EntryRow) => Promise<void>;
}) {
  const [row, setRow] = useState<EntryRow>(() => ({
    ...blankEntry("products"),
    sku: `AF-${crypto.randomUUID()}`,
    unit_of_measurement: "piece",
    cost_price: "0",
    selling_price: "0",
    product_type: "Stockable",
    ...initial,
  }));
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const [error, setError] = useState("");
  const optionsId = useId();
  const close = () => {
    if (!saving.current) onClose();
  };
  const set = (key: string, value: string) => setRow((r) => ({ ...r, [key]: value }));
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (saving.current) return;
    const payload: EntryRow = {
      ...row,
      min_stock_level: row["min_stock_level"]?.trim() || "0",
      catalogue_only: initial?.["id"] ? "false" : "true",
    };
    const errors = validateEntries(
      "products",
      [payload],
      existing.filter((r) => r["id"] !== initial?.["id"]),
      {
        ...references,
        category_name: supplierCategoryChoices(references, initial?.["category_name"]),
      },
    );
    if (!payload["category_name"]?.trim())
      errors.push({ row: 2, column: "category_name", reason: "Select a category" });
    if (!["Stockable", "Service"].includes(payload["product_type"] ?? ""))
      errors.push({ row: 2, column: "product_type", reason: "Choose Stockable or Service" });
    if (payload["product_type"] === "Service" && Number(payload["quantity"]) > 0)
      errors.push({
        row: 2,
        column: "quantity",
        reason: "Service items do not hold physical stock",
      });
    if (errors.length) {
      if (errors.some((e) => !basicKeys.has(e.column) && e.column !== "product_type"))
        setMore(true);
      setError(
        errors
          .map(
            (e) =>
              `${ENTRY_MODELS.products.fields.find((f) => f.key === e.column)?.label ?? e.column}: ${e.reason}`,
          )
          .join("; "),
      );
      return;
    }
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      await onSave(payload);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Product could not be saved");
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return (
    <Modal
      title={initial?.["id"] ? "Edit Product" : "Add Product"}
      contained
      compact
      onClose={close}
    >
      <form noValidate onSubmit={submit} className="flex min-h-0 flex-col overflow-hidden">
        <fieldset
          disabled={busy}
          className="min-h-0 min-w-0 space-y-5 overflow-y-auto overscroll-contain p-5 sm:p-6"
        >
          <SupplierProductBasics row={row} references={references} onChange={set} />
          <button
            type="button"
            aria-expanded={more}
            aria-controls={optionsId}
            onClick={() => setMore((v) => !v)}
            className="flex items-center gap-2 py-1 text-sm font-semibold text-blue-700"
          >
            <ChevronDown aria-hidden="true" className={`size-4 ${more ? "rotate-180" : ""}`} />
            More options
          </button>
          {more && (
            <div id={optionsId} className="space-y-4 border-t border-slate-200 pt-4">
              {ENTRY_MODELS.products.fields
                .filter(
                  (f) =>
                    !basicKeys.has(f.key) &&
                    !(row["product_type"] === "Service" && stockKeys.has(f.key)),
                )
                .map((f) => (
                  <label
                    key={f.key}
                    className="grid gap-2 sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-center sm:gap-6"
                  >
                    <span className="text-sm text-slate-600 sm:text-right">{f.label}</span>
                    {f.type === "boolean" ? (
                      <input
                        type="checkbox"
                        checked={row[f.key] === "true"}
                        onChange={(e) => set(f.key, String(e.target.checked))}
                      />
                    ) : f.options || references[f.key] ? (
                      <select
                        className={inputCls}
                        value={row[f.key] ?? ""}
                        onChange={(e) => set(f.key, e.target.value)}
                      >
                        <option value="">—</option>
                        {(
                          f.options?.map((v) => ({ value: v, label: v })) ??
                          references[f.key] ??
                          []
                        ).map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        className={inputCls}
                        type={
                          f.type === "number" || f.type === "integer"
                            ? "number"
                            : f.type === "date"
                              ? "date"
                              : "text"
                        }
                        min={f.type === "number" || f.type === "integer" ? 0 : undefined}
                        step={f.type === "number" ? "any" : f.type === "integer" ? 1 : undefined}
                        value={row[f.key] ?? ""}
                        onChange={(e) => set(f.key, e.target.value)}
                      />
                    )}
                  </label>
                ))}
            </div>
          )}
        </fieldset>
        <div className="shrink-0 space-y-3 border-t border-slate-200 bg-white px-5 py-4 sm:px-6">
          {error && (
            <p role="alert" className="max-h-24 overflow-y-auto break-words text-sm text-rose-600">
              {error}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className={`${ghostBtn} min-h-10 px-5 text-sm`}
              disabled={busy}
              onClick={close}
            >
              Close
            </button>
            <button type="submit" className={`${primaryBtn} min-h-10 px-5 text-sm`} disabled={busy}>
              {busy ? "Saving…" : "Save"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}
