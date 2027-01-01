import { useInventoryScope } from "@/hooks/useInventoryScope";
import { completeInventoryCategories } from "@/lib/inventory-import-categories";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { googleSheetShortcutUrl, type BulkSheet } from "@/lib/bulk-import";
import Papa from "papaparse";
import { Download, FileSpreadsheet, Upload, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EntryService, WorkspaceService } from "@/lib/pharmacy-service";
import {
  ENTRY_MODELS,
  blankEntry,
  fillBarcodes,
  replaceEntryReference,
  validateEntries,
  type EntryModule,
  type EntryRow,
} from "@/lib/entry-model";
import type { Workspace } from "@/lib/pharmacy-types";
import { can } from "@/lib/workspace";
import { Modal, SectionHeader, inputCls } from "./ws-ui";
import { ImportCategorySuggestion } from "./ImportCategorySuggestion";
import { ImportAutoResolve } from "./ImportAutoResolve";
import { ImportIssuesPanel } from "./ImportIssuesPanel";
import { detectImportIssues, blockingRows } from "@/lib/import-issues";
import { PlanFeatureGate } from "./PlanFeatureGate";
import { assignProductImportBranch, selectedImportBranch } from "@/lib/import-branch";
import { HEADER_ALIASES, normalizeImportValue, normalizeProductUnit } from "@/lib/import-normalize";
import { completeProductImportRows, mergeImportCorrections } from "@/lib/product-import-defaults";
import { useServerFn } from "@tanstack/react-start";
import { aiMapImportColumns } from "@/lib/import-suggestions.functions";
import { matchPhotosToRows } from "@/lib/import-photos";
import { aiMatchProductPhoto } from "@/lib/import-photos.functions";
const shrink = (f: File) =>
  new Promise<string>((ok, no) => {
    const img = new Image();
    const u = URL.createObjectURL(f);
    img.onload = () => {
      const k = Math.min(1, 512 / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * k);
      c.height = Math.round(img.height * k);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      ok(c.toDataURL("image/jpeg", 0.8));
    };
    img.onerror = () => no(new Error("Unreadable image"));
    img.src = u;
  });
import { cloudhike } from "@/lib/cloudhike-browser-client";
import { Sparkles, ImageIcon } from "lucide-react";
import { InventoryDocumentUpload } from "./InventoryDocumentUpload";
import {
  autofillInventoryRows,
  createInventorySkuAllocator,
  prepareInventoryImport,
  type ImportEvidence,
} from "@/lib/inventory-import";
import type { ProductProposal } from "@/lib/covlo-documents";
import { suggestImportCategory } from "@/lib/import-suggestions.functions";
import {
  enterpriseEnabled,
  matchingEnterpriseTemplate,
  type EnterpriseImportKind,
} from "@/lib/enterprise-elite";
import { EnterpriseWorkspace } from "./EnterpriseWorkspace";
import { ImportFeedback } from "./ImportFeedback";
import { importErrorMessage } from "@/lib/import-error";

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
export function ImportsTab({
  ws,
  initialModule = "products",
}: {
  ws: Workspace;
  initialModule?: EntryModule;
}) {
  const assigned = enterpriseEnabled(ws.enterprise, "custom_imports");
  const [selected, setSelected] = useState<"standard" | EnterpriseImportKind | null>(null);
  const [initialFile, setInitialFile] = useState<File | null>(null);
  const profile =
    selected ??
    (assigned && initialModule === "products"
      ? "products"
      : assigned && initialModule === "batches"
        ? "stock"
        : "standard");
  return (
    <div className="space-y-4">
      <label className="block rounded-2xl border border-slate-200 bg-white p-4">
        <span className="mb-2 block text-sm font-bold">Import template</span>
        <select
          aria-label="Import template"
          className={inputCls}
          value={profile}
          onChange={(e) => {
            setInitialFile(null);
            setSelected(e.target.value as typeof profile);
          }}
        >
          <option value="standard">AfyaDawa standard import</option>
          <option value="products">
            Products template — Product Name, Barcode, Category, Min Stock, Type
          </option>
          <option value="stock">
            Stock template — Code, Product Name, Buy Price, Sell Price, Quantity
          </option>
        </select>
      </label>
      {profile === "standard" ? (
        <div
          onFocusCapture={() => {
            if (selected === null) setSelected("standard");
          }}
        >
          <StandardImportsTab
            ws={ws}
            initialModule={initialModule}
            onTemplateDetected={(kind, file) => {
              setInitialFile(file);
              setSelected(kind);
            }}
          />
        </div>
      ) : (
        <EnterpriseWorkspace ws={ws} templateKind={profile} initialFile={initialFile} />
      )}
    </div>
  );
}
function StandardImportsTab({
  ws,
  initialModule = "products",
  onTemplateDetected,
}: {
  ws: Workspace;
  initialModule?: EntryModule;
  onTemplateDetected: (kind: EnterpriseImportKind, file: File) => void;
}) {
  const [module, setModule] = useState<EntryModule>(initialModule);
  const [headers, setHeaders] = useState<string[]>([]);
  const [source, setSource] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [rows, setRows] = useState<EntryRow[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [sheets, setSheets] = useState<string[]>([]);
  const [sheet, setSheet] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeTone, setNoticeTone] = useState<"info" | "success" | "error">("info");
  const [confirm, setConfirm] = useState(false);
  const inventoryScope = useInventoryScope(ws, true, false);
  const branchId = inventoryScope.branch;
  const setBranchId = inventoryScope.setBranch;
  const [excluded, setExcluded] = useState<Set<number>>(new Set());
  const [documentSource, setDocumentSource] = useState<{
    reviewId: string;
    originals: ProductProposal[];
    evidence: ImportEvidence[];
    warnings: string[];
  } | null>(null);
  const [documentVerified, setDocumentVerified] = useState(false);
  const [previewPage, setPreviewPage] = useState(0);
  const fixScope = useRef("");
  fixScope.current = `${ws.id}:${branchId}:${module}`;
  useEffect(() => {
    setRows([]);
    setHeaders([]);
    setDocumentSource(null);
    setDocumentVerified(false);
    setBusy(false);
    setNotice("");
    setConfirm(false);
    setFile(null);
  }, [ws.id]);
  useEffect(() => {
    setPreviewPage(0);
  }, [rows.length]);
  const qc = useQueryClient();
  const model = ENTRY_MODELS[module];
  const aiMap = useServerFn(aiMapImportColumns);
  const aiPhoto = useServerFn(aiMatchProductPhoto);
  const runAiMap = async () => {
    setBusy(true);
    setNotice("");
    try {
      const r = await aiMap({
        data: {
          pharmacyId: ws.id,
          headers,
          sample: source.slice(0, 6).map((row) => row.map((v) => String(v).slice(0, 300))),
          fields: model.fields.map((f) => ({ key: f.key, label: f.label })),
        },
      });
      if (r.error) setNotice(r.error);
      else {
        setMapping((m) => ({ ...m, ...r.mapping }));
        setRows([]);
        setNotice(`AI matched ${Object.keys(r.mapping).length} columns. Check them, then preview.`);
      }
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "AI mapping failed");
    } finally {
      setBusy(false);
    }
  };
  const attachPhotos = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith("image/") && f.size <= 5 * 1024 * 1024);
    const matches = matchPhotosToRows(rows, imgs);
    setBusy(true);
    try {
      const used = new Set(matches.values());
      const taken = new Set(matches.keys());
      let aiCount = 0;
      for (const f of imgs) {
        if (used.has(f)) continue;
        const candidates = rows
          .map((r, i) => ({
            i,
            label: [r["name"], r["brand_name"], r["generic_name"], r["strength"], r["dosage_form"]]
              .filter(Boolean)
              .join(" · ")
              .slice(0, 200),
          }))
          .filter((c) => !taken.has(c.i) && !rows[c.i]?.["image_url"] && c.label)
          .slice(0, 800);
        if (!candidates.length) break;
        setNotice(`AI is reading photo ${f.name}…`);
        try {
          const r = await aiPhoto({
            data: { pharmacyId: ws.id, image: await shrink(f), candidates },
          });
          if (r.i !== null) {
            matches.set(r.i, f);
            taken.add(r.i);
            aiCount++;
          }
        } catch (e) {
          setNotice(e instanceof Error ? e.message : "AI photo reading failed");
          break;
        }
      }
      if (!matches.size) {
        setNotice("No photo matched a product, by file name or by AI reading the pack.");
        return;
      }
      const paths = new Map<number, string>();
      for (const [i, f] of matches) {
        const safe = f.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-60);
        const path = `${ws.id}/${Date.now()}-${i}-${safe}`;
        const { error } = await cloudhike.storage
          .from("product-images")
          .upload(path, f, { contentType: f.type });
        if (error) throw new Error(`Photo upload failed: ${error.message}`);
        paths.set(i, path);
      }
      setRows((all) => all.map((r, i) => (paths.has(i) ? { ...r, image_url: paths.get(i)! } : r)));
      setNotice(
        `${paths.size} photos matched to products (${aiCount} recognised by AI from the pack; ${rows.length - paths.size} rows still without a photo).`,
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Photo upload failed");
    } finally {
      setBusy(false);
    }
  };
  const refsQuery = useQuery({
    queryKey: ["entry-refs", ws.id, module, branchId],
    queryFn: () => EntryService.references(ws.id, module, module === "products" ? branchId : undefined),
  });
  const existingQuery = useQuery({
    queryKey: ["entry", ws.id, module, branchId],
    queryFn: () => EntryService.list(ws.id, module, module === "products" ? branchId : undefined),
  });
  const branchesQuery = useQuery({
    queryKey: ["ws", ws.id, "branches"],
    queryFn: () => WorkspaceService.getBranches(ws.id),
  });
  const branches = branchesQuery.data ?? [];
  const selectedBranch = selectedImportBranch(branches, branchId);
  const branchRequired = module === "products";
  const branchBlocked =
    branchRequired && (!selectedBranch || branchesQuery.isPending || !!branchesQuery.error);
  const refs = refsQuery.data ?? {};
  const existing = existingQuery.data ?? [];
  const { data: history = [] } = useQuery({
    queryKey: ["import-history", ws.id],
    queryFn: () => EntryService.history(ws.id),
  });
  const allErrors = [
    ...validateEntries(module, rows, existing, refs),
    ...(documentSource && module === "products"
      ? rows.flatMap((row, index) =>
          ["cost_price", "selling_price", "quantity", "is_prescription_required"]
            .filter((key) => !(row[key] ?? "").trim())
            .map((column) => ({
              row: index + 2,
              column,
              reason:
                "Verify this missing value from the source, inventory record or confirmed input before importing",
            })),
        )
      : []),
  ];
  const errors = allErrors.filter((e) => e.row < 2 || !excluded.has(e.row - 2));
  const issues = detectImportIssues(rows, allErrors, excluded);
  const blocked = blockingRows(issues);
  const readyRows = rows.filter((_, i) => !excluded.has(i));
  const setCell = (i: number, c: string, v: string) => {
    setDocumentVerified(false);
    setRows((all) =>
      all.map((x, n) =>
        n === i
          ? {
              ...x,
              [c]: c === "unit_of_measurement" ? normalizeProductUnit(v) : v,
              ...(c === "unit_of_measurement" &&
              !x["dosage_form"]?.trim() &&
              v.trim() &&
              ["tablet", "capsule"].includes(normalizeProductUnit(v))
                ? { dosage_form: v.trim() }
                : {}),
            }
          : x,
      ),
    );
  };
  const checking = refsQuery.isPending || existingQuery.isPending;
  const lookupError = refsQuery.error ?? existingQuery.error;
  const unresolved = Array.from(
    new Map(
      errors
        .filter(
          (e) =>
            e.reason.startsWith("Unknown or ambiguous reference:") &&
            ["category_name", "supplier_name"].includes(e.column),
        )
        .map((e) => {
          const value = rows[e.row - 2]?.[e.column] ?? "";
          return [`${e.column}:${value.trim().toLowerCase()}`, { column: e.column, value }];
        }),
    ).values(),
  );
  const editable = can(
    ws,
    module === "staff" ? "manageStaff" : module === "branches" ? "manageBranches" : "manageStock",
    ws.status,
  );
  const fixAndAutofill = async () => {
    if (busy || checking || lookupError || !editable || branchBlocked || module !== "products")
      return;
    const scope = fixScope.current;
    setBusy(true);
    setDocumentVerified(false);
    setConfirm(false);
    setNotice(
      "AI is checking inventory matches, completing verified details and normalizing the datasheet…",
    );
    try {
      const [catalogue, references] = await Promise.all([
        existingQuery.refetch(),
        refsQuery.refetch(),
      ]);
      if (fixScope.current !== scope) return;
      if (catalogue.error || references.error)
        throw new Error("Could not verify inventory references. No values changed.");
      const included = rows.flatMap((_, index) => (excluded.has(index) ? [] : [index]));
      const active = included.map((index) => rows[index]!);
      const prepared = autofillInventoryRows(
        active,
        catalogue.data ?? [],
        references.data ?? {},
        createInventorySkuAllocator([...(catalogue.data ?? []), ...active]),
      );
      const completion = await completeInventoryCategories(
        prepared.rows,
        (references.data?.["category_name"] ?? []).map((ref) => ref.value),
        (row) =>
          suggestImportCategory({
            data: {
              pharmacyId: ws.id,
              unmatchedCategory: row["category_name"] || "Missing category",
              details: ["name", "generic_name", "brand_name", "dosage_form", "strength"]
                .map((key) => row[key] ?? "")
                .join(" / ")
                .slice(0, 4000),
            },
          }),
        { active: () => fixScope.current === scope, progress: setNotice },
      );
      prepared.rows = completion.rows;
      prepared.evidence.push(...completion.evidence);
      prepared.warnings.push(...completion.warnings);
      if (fixScope.current !== scope) return;
      let cursor = 0,
        changed = 0;
      const next = rows.map((row, index) => {
        if (excluded.has(index)) return row;
        const fixed = prepared.rows[cursor++]!;
        changed += Object.keys(fixed).filter(
          (field) => (fixed[field] ?? "") !== (row[field] ?? ""),
        ).length;
        return fixed;
      });
      setRows((current) => mergeImportCorrections(current, rows, next));
      setDocumentVerified(false);
      setDocumentSource((previous) =>
        previous
          ? {
              ...previous,
              evidence: [
                ...previous.evidence,
                ...prepared.evidence.map((change) => ({
                  ...change,
                  row: (included[change.row - 2] ?? change.row - 2) + 2,
                })),
              ],
              warnings: [...new Set([...previous.warnings, ...prepared.warnings])],
            }
          : null,
      );
      setNotice(
        `AI Fix & Autofill finished: ${changed} values completed or normalized. Your edits, prices, quantity, batch numbers and supplied expiry dates are preserved. Blank expiry dates use import date + 3 years. Review remaining validation errors.${prepared.warnings.length ? " " + [...new Set(prepared.warnings)].join(" ") : ""}`,
      );
    } catch (error) {
      if (fixScope.current === scope)
        setNotice(error instanceof Error ? error.message : "AI fix failed. No values changed.");
    } finally {
      if (fixScope.current === scope) setBusy(false);
    }
  };
  const prepareDocument = async (
    proposals: ProductProposal[],
    document: File,
    reviewId: string,
    reportProgress: (message: string) => void,
  ) => {
    if (branchBlocked || !selectedBranch)
      throw new Error("Choose an active branch before extracting products.");
    if (existingQuery.isPending || refsQuery.isPending || lookupError)
      throw new Error("Inventory references are unavailable. Retry before importing.");
    const scope = fixScope.current;
    const prepared = prepareInventoryImport(
      proposals,
      existing,
      refs,
      createInventorySkuAllocator([
        ...existing,
        ...proposals.map((row) => ({ sku: row.sku ?? "" })),
      ]),
    );
    const publish = () => {
      if (fixScope.current !== scope) return;
      setRows(assignProductImportBranch(prepared.rows, selectedBranch));
      setFile(document);
      setHeaders([]);
      setExcluded(new Set());
      setConfirm(false);
      setDocumentVerified(false);
      setDocumentSource({
        reviewId,
        originals: proposals,
        evidence: [...prepared.evidence],
        warnings: [...new Set(prepared.warnings)],
      });
    };
    // Show extracted values before optional network enrichment, rather than withholding the entire table.
    publish();
    const initialRows = assignProductImportBranch(prepared.rows, selectedBranch);
    const completion = await completeInventoryCategories(
      prepared.rows,
      (refs["category_name"] ?? []).map((ref) => ref.value),
      (row) =>
        suggestImportCategory({
          data: {
            pharmacyId: ws.id,
            unmatchedCategory: row["category_name"] || "Missing category",
            details: ["name", "generic_name", "brand_name", "dosage_form", "strength"]
              .map((key) => row[key] ?? "")
              .join(" / ")
              .slice(0, 4000),
          },
        }),
      { active: () => fixScope.current === scope, progress: reportProgress },
    );
    if (fixScope.current !== scope) return;
    prepared.rows = completion.rows;
    prepared.evidence.push(...completion.evidence);
    prepared.warnings.push(...completion.warnings);
    setRows((current) =>
      mergeImportCorrections(
        current,
        initialRows,
        assignProductImportBranch(prepared.rows, selectedBranch),
      ),
    );
    setDocumentVerified(false);
    setDocumentSource((previous) =>
      previous
        ? {
            ...previous,
            evidence: [...prepared.evidence],
            warnings: [...new Set(prepared.warnings)],
          }
        : previous,
    );
    setNotice(
      `Inventory datasheet ready. Review remaining validation errors before importing.${completion.warnings.length ? " " + completion.warnings.join(" ") : ""}`,
    );
  };
  const openDocument = useRef<((file: File) => Promise<void>) | null>(null);
  const [googleLink, setGoogleLink] = useState<string | null>(null);
  const pendingKey = "entry-sheet:" + ws.id;
  const googleSheets = useRef<BulkSheet[]>([]);
  async function connectSheet() {
    setNotice("");
    setBusy(true);
    try {
      const url = googleSheetShortcutUrl(JSON.stringify({ url: googleLink?.trim() }));
      const { bulkImportCommand } = await import("@/lib/bulk-import.functions");
      const destination = JSON.parse(
        await bulkImportCommand({ data: { action: "connect", pharmacyId: ws.id, branchId } }),
      );
      const state = new URL(destination).searchParams.get("state");
      if (!state) throw Error("Could not start the Google connection.");
      sessionStorage.setItem(pendingKey, JSON.stringify({ branchId, url, state }));
      location.assign(destination);
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Google connection failed");
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    const match = /^#imports\/connected\/([A-Za-z0-9_-]+)$/.exec(location.hash);
    if (!match || !branchesQuery.data || module !== "products") return;
    const raw = sessionStorage.getItem(pendingKey);
    if (!raw) return;
    let pending;
    try {
      pending = JSON.parse(raw);
    } catch {
      sessionStorage.removeItem(pendingKey);
      return;
    }
    if (pending?.state !== match[1] || !selectedImportBranch(branches, pending.branchId)) return;
    if (branchId !== pending.branchId) {
      setBranchId(pending.branchId);
      return;
    }
    sessionStorage.removeItem(pendingKey);
    window.history.replaceState(
      window.history.state,
      "",
      location.pathname + location.search + "#imports",
    );
    setGoogleLink(pending.url);
    void load(new File([JSON.stringify({ url: pending.url })], "Google Sheet.gsheet"));
  }, [branchesQuery.data, branchId, module, pendingKey]);
  useEffect(
    () =>
      inventoryScope.registerBranchGuard?.(() => {
        if (busy) return false;
        return (
          !rows.length || window.confirm("Change branch and clear the current import preview?")
        );
      }),
    [inventoryScope.registerBranchGuard, busy, rows.length],
  );
  useEffect(() => {
    setFile(null);
    setSheets([]);
    setHeaders([]);
    setSource([]);
    googleSheets.current = [];
    setGoogleLink(null);
    setDocumentSource(null);
    setDocumentVerified(false);
    setRows([]);
    setConfirm(false);
  }, [branchId]);
  const load = async (f: File, worksheet?: string) => {
    setNoticeTone("info");
    if (branchBlocked) {
      setNotice("Select an active branch before uploading products.");
      return;
    }
    if (module === "products" && /\.(pdf|png|jpe?g|webp|docx?)$/i.test(f.name)) {
      setSheets([]);
      await openDocument.current?.(f);
      return;
    }
    setFile(f);
    setSheets([]);
    setConfirm(false);
    setExcluded(new Set());
    setBusy(true);
    setNotice("");
    setRows([]);
    setDocumentSource(null);
    setDocumentVerified(false);
    try {
      let data: string[][];
      if (f.size > 10 * 1024 * 1024) throw new Error("Upload a file smaller than 10 MB");
      if (/\.gsheet$/i.test(f.name) && module === "products") {
        if (!worksheet) {
          const url = googleSheetShortcutUrl(await f.text());
          setGoogleLink(url);
          const { bulkImportCommand } = await import("@/lib/bulk-import.functions");
          googleSheets.current = JSON.parse(
            await bulkImportCommand({
              data: { action: "read-sheets", url, pharmacyId: ws.id, branchId },
            }),
          );
        }
        const selected =
          googleSheets.current.find((s) => s.name === worksheet) ?? googleSheets.current[0];
        if (!selected) throw Error("Google Sheet is empty.");
        setSheets(googleSheets.current.map((s) => s.name));
        setSheet(selected.name);
        data = [selected.headers, ...selected.rows];
      } else if (/\.(csv|tsv|txt)$/i.test(f.name)) {
        const text = (await f.text()).replace(/^\uFEFF/, "").trim();
        if (
          /\.txt$/i.test(f.name) &&
          !/[,;|\t]/.test(text.split(/\r?\n/)[0] ?? "") &&
          / {2,}/.test(text)
        )
          data = text
            .split(/\r?\n/)
            .filter((v) => v.trim())
            .map((v) => v.trim().split(/ {2,}/));
        else {
          const parsed = Papa.parse<string[]>(text, { skipEmptyLines: "greedy" });
          const error = parsed.errors.find((e) => e.code !== "UndetectableDelimiter");
          if (error) throw Error(error.message);
          data = parsed.data;
        }
        if (
          /\.txt$/i.test(f.name) &&
          data.length &&
          data.every((r) => r.length === 1) &&
          !model.fields.some((field) =>
            [field.key, field.label].some((k) => k.toLowerCase() === data[0]?.[0]?.toLowerCase()),
          )
        )
          data.unshift(["name"]);
      } else if (/\.xls$/i.test(f.name)) {
        const XLSX = await import("xlsx");
        const book = XLSX.read(await f.arrayBuffer(), { type: "array", sheetRows: 5002 });
        const selected = worksheet ?? book.SheetNames[0];
        if (!selected || !book.Sheets[selected]) throw Error("Workbook is empty.");
        const area = XLSX.utils.decode_range(
          book.Sheets[selected]["!fullref"] ?? book.Sheets[selected]["!ref"] ?? "A1",
        );
        if (area.e.r - area.s.r > 5000 || area.e.c - area.s.c >= 100)
          throw Error("Import at most 5,000 rows and 100 columns per worksheet.");
        setSheet(selected);
        setSheets(book.SheetNames);
        data = XLSX.utils.sheet_to_json<string[]>(book.Sheets[selected], {
          header: 1,
          raw: false,
          defval: "",
          blankrows: false,
        });
      } else if (f.name.toLowerCase().endsWith(".xlsx")) {
        const { default: read, readSheet } = await import("read-excel-file/browser");
        const names = (await read(f)).map((s) => s.sheet);
        setSheets(names);
        const selected = worksheet ?? names[0];
        setSheet(selected ?? "");
        const values = await readSheet(f, selected);
        data = values.map((r) =>
          r.map((v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? ""))),
        );
      } else throw new Error("Choose a supported spreadsheet, text file or inventory document");
      const h = (data[0] ?? []).map((x) => x.trim());
      const knownTemplate = matchingEnterpriseTemplate(h);
      if (
        knownTemplate &&
        /\.(xlsx|csv)$/i.test(f.name) &&
        (ws.role === "admin" || enterpriseEnabled(ws.enterprise, "custom_imports"))
      ) {
        onTemplateDetected(knownTemplate, f);
        return;
      }
      if (!h.length || new Set(h).size !== h.length)
        throw new Error("Column headers must be present and unique");
      if (data.length > 5001) throw new Error("Import no more than 5000 rows at a time");
      setHeaders(h);
      setSource(data.slice(1).filter((r) => r.some((v) => v.trim())));
      const norm = (x: string) =>
        x
          .toLowerCase()
          .replace(/\(.*?\)/g, "")
          .replace(/[^a-z0-9]/g, "");
      setMapping(
        Object.fromEntries(
          model.fields.map((f) => [
            f.key,
            h.find((x) => x.toLowerCase() === f.key) ??
              h.find((x) => norm(x) === norm(f.key) || norm(x) === norm(f.label)) ??
              h.find((x) => (HEADER_ALIASES[f.key] ?? []).includes(norm(x))) ??
              "",
          ]),
        ),
      );
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Upload failed");
      setHeaders([]);
    } finally {
      setBusy(false);
    }
  };
  const template = async (excel: boolean) => {
    const keys = model.fields.map((f) => f.key);
    if (!excel) {
      download(
        `${module}-template.csv`,
        Papa.unparse([keys, keys.map((k) => blankEntry(module)[k] ?? "")]),
      );
      return;
    }
    const { default: write } = await import("write-excel-file/browser");
    await write([
      keys.map((value) => ({ value, type: String })),
      keys.map((k) => ({ value: blankEntry(module)[k] ?? "", type: String })),
    ]).toFile(`${module}-template.xlsx`);
  };
  return (
    <div className="space-y-5">
      <SectionHeader title="Bulk imports" />
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm">
          Module
          <select
            aria-label="Import module"
            className={inputCls}
            value={module}
            disabled={busy}
            onChange={(e) => {
              setModule(e.target.value as EntryModule);
              setDocumentSource(null);
              setDocumentVerified(false);
              setRows([]);
              setHeaders([]);
              setFile(null);
              setSheets([]);
              setConfirm(false);
              setNotice("");
            }}
          >
            {Object.entries(ENTRY_MODELS)
              .filter(([key]) => key !== "settings")
              .map(([key, m]) => (
                <option key={key} value={key}>
                  {m.label}
                </option>
              ))}
          </select>
        </label>
        <Button variant="outline" onClick={() => void template(false)}>
          <Download />
          CSV template
        </Button>
        <Button variant="outline" onClick={() => void template(true)}>
          <FileSpreadsheet />
          Excel template
        </Button>
      </div>
      {branchRequired && !branchId && !branchesQuery.isPending && !branchesQuery.error && (
        <p role="status" className="text-sm text-muted-foreground">
          Select an active branch using the selector at the top.
        </p>
      )}
      {branchRequired && branchesQuery.error && (
        <p role="alert" className="text-sm text-destructive">
          Could not load branches.
          <Button variant="outline" onClick={() => void branchesQuery.refetch()}>
            Retry
          </Button>
        </p>
      )}
      {branchRequired &&
        !branchesQuery.isPending &&
        !branchesQuery.error &&
        branches.filter((b) => b.is_active && b.code.trim()).length === 0 && (
          <p role="status" className="text-sm text-muted-foreground">
            No active branch available.
          </p>
        )}
      {module === "products" && editable && (
        <InventoryDocumentUpload
          key={`${ws.id}:${branchId}`}
          ws={ws}
          branchId={branchId}
          disabled={busy || branchBlocked || checking || !!lookupError}
          openFile={openDocument}
          onTableFile={(f) => void load(f)}
          onPrepared={prepareDocument}
          onBusy={(value) => {
            setBusy(value);
            if (value) {
              setSheets([]);
              setRows([]);
              setHeaders([]);
              setDocumentSource(null);
              setDocumentVerified(false);
              setConfirm(false);
            }
          }}
        />
      )}
      {editable && (
        <label className="flex items-center gap-3 border border-dashed border-border rounded-lg p-4 text-sm">
          <Upload />
          <input
            aria-describedby="import-file-formats"
            aria-label="Upload import file"
            type="file"
            accept={
              ".csv,.xlsx,.xls,.tsv,.txt" +
              (module === "products" ? ",.pdf,.png,.jpg,.jpeg,.webp,.doc,.docx,.gsheet" : "")
            }
            disabled={
              busy || branchBlocked || (module === "products" && (checking || !!lookupError))
            }
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                e.target.value = "";
                void load(f);
              }
            }}
          />
          <span id="import-file-formats" className="text-xs text-muted-foreground">
            Excel (.xlsx, .xls), CSV, TSV, plain text
            {module === "products" ? ", PDF, JPG, PNG, WebP, Word or Google Sheets (.gsheet)" : ""}.
          </span>
        </label>
      )}
      {module === "products" && editable && (
        <div className="flex flex-wrap items-center gap-2">
          {googleLink === null ? (
            <Button
              variant="outline"
              disabled={busy || branchBlocked}
              onClick={() => setGoogleLink("")}
            >
              Import Google Sheet
            </Button>
          ) : (
            <>
              <input
                className={inputCls}
                aria-label="Google Sheets link"
                placeholder="Paste your Google Sheets link"
                value={googleLink}
                onChange={(e) => setGoogleLink(e.target.value)}
              />
              <Button
                variant="outline"
                disabled={busy || branchBlocked || !googleLink.trim()}
                onClick={() =>
                  void load(
                    new File([JSON.stringify({ url: googleLink.trim() })], "Google Sheet.gsheet"),
                  )
                }
              >
                Read sheet
              </Button>
              <Button
                variant="outline"
                disabled={busy || branchBlocked || !googleLink.trim()}
                onClick={() => void connectSheet()}
              >
                Connect my Google account
              </Button>
            </>
          )}
        </div>
      )}
      {sheets.length > 1 && (
        <label>
          Worksheet
          <select
            aria-label="Worksheet"
            className={inputCls}
            value={sheet}
            onChange={(e) => {
              setSheet(e.target.value);
              if (file) void load(file, e.target.value);
            }}
          >
            {sheets.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
      )}
      {headers.length > 0 && (
        <>
          <h3 className="font-bold">Column mapping · {source.length} rows</h3>
          <div className="grid sm:grid-cols-3 gap-3">
            {model.fields.map((f) => (
              <label className="text-xs" key={f.key}>
                {f.key}
                {f.required ? " *" : ""}
                <select
                  aria-label={`Map ${f.key}`}
                  className={inputCls}
                  value={mapping[f.key] ?? ""}
                  onChange={(e) => {
                    setMapping((m) => ({ ...m, [f.key]: e.target.value }));
                    setRows([]);
                  }}
                >
                  <option value="">Default / empty</option>
                  {headers.map((h) => (
                    <option key={h}>{h}</option>
                  ))}
                </select>
              </label>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {editable && (
              <PlanFeatureGate ws={ws} feature="import_ai">
                <Button
                  variant="outline"
                  disabled={busy || !source.length}
                  onClick={() => void runAiMap()}
                >
                  <Sparkles />
                  AI read my columns
                </Button>
              </PlanFeatureGate>
            )}
            <Button
              disabled={busy || branchBlocked || !source.length}
              onClick={() => {
                if (branchBlocked) return;
                const mapped = source.map((values) =>
                  Object.fromEntries(
                    model.fields.map((f) => [
                      f.key,
                      mapping[f.key]
                        ? normalizeImportValue(
                            f,
                            values[headers.indexOf(mapping[f.key] ?? "")] ?? "",
                          )
                        : (f.default ?? ""),
                    ]),
                  ),
                );
                setExcluded(new Set());
                setRows(
                  module === "products"
                    ? fillBarcodes(
                        assignProductImportBranch(
                          completeProductImportRows(mapped),
                          selectedBranch,
                        ),
                      )
                    : mapped,
                );
              }}
            >
              Preview and validate
            </Button>
          </div>
        </>
      )}
      {documentSource && rows.length > 0 && (
        <div className="space-y-2 rounded-lg border border-border p-3 text-sm">
          <details>
            <summary>Extraction sources &amp; corrections</summary>
            <p>
              Source file: {file?.name} · Review: {documentSource.reviewId}
            </p>
            <ul>
              {documentSource.warnings.map((warning, index) => (
                <li key={index}>{warning}</li>
              ))}
            </ul>
            <p>
              {documentSource.evidence.length} values completed or normalized from verified
              inventory, configured defaults or an authorized category suggestion.
            </p>
            <Button
              variant="outline"
              onClick={() =>
                download("inventory-extraction-audit.json", JSON.stringify(documentSource, null, 2))
              }
            >
              Download original values &amp; correction audit
            </Button>
          </details>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={documentVerified}
              disabled={busy}
              onChange={(e) => setDocumentVerified(e.target.checked)}
            />
            I checked the extracted product identities, units, numerical values and AI suggestions
            against the source.
          </label>
        </div>
      )}
      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap justify-between gap-2">
            <h3 className="font-bold">
              Preview · {rows.length} records · {errors.length} errors
            </h3>
            {errors.length > 0 && (
              <Button
                variant="outline"
                onClick={() =>
                  download(
                    `${module}-errors.csv`,
                    Papa.unparse(
                      errors.map((e) => ({
                        ...rows[e.row - 2],
                        row: e.row,
                        column: e.column,
                        reason: e.reason,
                      })),
                    ),
                  )
                }
              >
                <Download />
                Error report
              </Button>
            )}
          </div>
          {module === "products" && editable && (
            <div className="flex flex-wrap items-center gap-3">
              <Button
                disabled={busy || checking || !!lookupError || branchBlocked || !readyRows.length}
                onClick={() => void fixAndAutofill()}
              >
                <Sparkles />
                AI Fix &amp; Autofill
              </Button>
              <span className="text-xs text-muted-foreground">
                Fills source-supported details, repeated name fields, product-name SKUs and internal
                barcodes. Prices and quantities stay unchanged. Blank expiry dates default to import
                date + 3 years; supplied dates are preserved. Default dates are not dates read from
                packaging.
              </span>
            </div>
          )}
          {module === "products" && editable && (
            <label className="flex items-center gap-3 border border-dashed border-border rounded-lg p-3 text-sm">
              <ImageIcon />
              <span>
                Product photos (optional): select many images. Files named by SKU, barcode or name
                match instantly; for any other photo, AI reads the pack and links it to the right
                product. {rows.filter((r) => r["image_url"]).length}/{rows.length} have photos.
              </span>
              <input
                aria-label="Upload product photos"
                type="file"
                accept="image/*"
                multiple
                disabled={busy || branchBlocked}
                onChange={(e) => {
                  const f = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  if (f.length) void attachPhotos(f);
                }}
              />
            </label>
          )}
          {checking && (
            <p role="status" className="text-sm text-muted-foreground">
              Checking existing records…
            </p>
          )}
          {lookupError && (
            <div role="alert" className="text-sm text-destructive">
              Could not check existing records: {lookupError.message}
              <Button
                variant="outline"
                onClick={() => {
                  void refsQuery.refetch();
                  void existingQuery.refetch();
                }}
              >
                Retry
              </Button>
            </div>
          )}
          {!checking && issues.length > 0 && (
            <ImportIssuesPanel
              issues={issues}
              validCount={readyRows.length - blocked.size}
              excludedCount={excluded.size}
              onSet={setCell}
              onExclude={(i) => setExcluded((x) => new Set(x).add(i))}
              onRestoreAll={() => setExcluded(new Set())}
            />
          )}
          {!checking && unresolved.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-bold">Resolve unmatched categories and suppliers</h3>
                <PlanFeatureGate ws={ws} feature="import_ai">
                  <ImportAutoResolve
                    pharmacyId={ws.id}
                    unresolved={unresolved}
                    rows={rows}
                    disabled={!editable || busy || !!lookupError}
                    onApply={async (results) => {
                      await qc.invalidateQueries({ queryKey: ["entry-refs", ws.id] });
                      await refsQuery.refetch();
                      setRows((all) =>
                        results.reduce(
                          (acc, r) => replaceEntryReference(acc, r.column, r.value, r.name),
                          all,
                        ),
                      );
                    }}
                  />
                </PlanFeatureGate>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {unresolved.map(({ column, value }) => (
                  <div key={`${column}:${value}`} className="space-y-2">
                    <label className="text-sm">
                      {column === "category_name" ? "Category" : "Supplier"}: {value}
                      <select
                        aria-label={`Resolve ${column} ${value}`}
                        className={inputCls}
                        value=""
                        onChange={(e) => {
                          if (e.target.value)
                            setRows((all) =>
                              replaceEntryReference(
                                all,
                                column,
                                value,
                                e.target.value === "__none__" ? "" : e.target.value,
                              ),
                            );
                        }}
                      >
                        <option value="">Choose a replacement for all matching rows</option>
                        <option value="__none__">
                          {column === "category_name" ? "No category" : "No supplier"}
                        </option>
                        {(refs[column] ?? []).map((option, i) => (
                          <option key={`${option.value}:${i}`} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {column === "category_name" && (
                      <PlanFeatureGate ws={ws} feature="import_ai">
                        <ImportCategorySuggestion
                          key={`${ws.id}:${value}`}
                          pharmacyId={ws.id}
                          value={value}
                          rows={rows.filter(
                            (row) =>
                              (row["category_name"] ?? "").trim().toLowerCase() ===
                              value.trim().toLowerCase(),
                          )}
                          disabled={!editable || busy || !!lookupError}
                          onApply={(category) =>
                            setRows((all) =>
                              replaceEntryReference(all, "category_name", value, category),
                            )
                          }
                        />
                      </PlanFeatureGate>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="overflow-auto max-h-96 border border-border rounded-lg">
            <table className="text-xs text-left">
              <thead>
                <tr>
                  <th className="p-2">Row</th>
                  {model.fields.map((f) => (
                    <th className="p-2" key={f.key}>
                      {f.key}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.slice(previewPage * 100, (previewPage + 1) * 100).map((r, offset) => {
                  const i = previewPage * 100 + offset;
                  return (
                    <tr key={i}>
                      <td className="p-2">{i + 2}</td>
                      {model.fields.map((f) => (
                        <td className="p-1" key={f.key}>
                          <input
                            aria-label={`Row ${i + 2} ${f.key}`}
                            className="border border-input rounded p-1 w-32 bg-background text-foreground"
                            readOnly={branchRequired && f.key === "branch_code"}
                            value={r[f.key] ?? ""}
                            placeholder={!f.required && !f.type ? "Not provided" : undefined}
                            onChange={(e) => setCell(i, f.key, e.target.value)}
                          />
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {rows.length > 100 && (
            <div className="flex items-center gap-2 text-sm">
              <Button
                variant="outline"
                disabled={previewPage === 0 || busy}
                onClick={() => setPreviewPage((page) => page - 1)}
              >
                Previous rows
              </Button>
              <span>
                Page {previewPage + 1} of {Math.ceil(rows.length / 100)} · All {rows.length} rows
                validated
              </span>
              <Button
                variant="outline"
                disabled={(previewPage + 1) * 100 >= rows.length || busy}
                onClick={() => setPreviewPage((page) => page + 1)}
              >
                Next rows
              </Button>
            </div>
          )}
          {!checking && errors.length > 0 && (
            <p className="text-sm text-destructive">
              Import is blocked by {errors.length} errors. Fix them above, or click “Skip all
              problem rows” to import the {readyRows.length - blocked.size} ready rows now and fix
              the rest later.
            </p>
          )}
          {!checking && blocked.size > 0 && (
            <Button
              variant="outline"
              onClick={() => setExcluded((x) => new Set([...x, ...blocked]))}
            >
              Skip all problem rows ({blocked.size})
            </Button>
          )}
          {!editable && (
            <p className="text-sm text-muted-foreground">
              Your account does not currently have permission to import these records.
            </p>
          )}
          <Button
            disabled={
              !editable ||
              busy ||
              branchBlocked ||
              checking ||
              !!lookupError ||
              errors.length > 0 ||
              blocked.size > 0 ||
              !readyRows.length ||
              (!!documentSource && !documentVerified)
            }
            onClick={() => setConfirm(true)}
          >
            <Check />
            Import {readyRows.length} records
          </Button>
        </>
      )}
      <ImportFeedback message={notice} tone={noticeTone} reveal={noticeTone !== "info"} />
      {confirm && (
        <Modal title="Confirm import" onClose={() => !busy && setConfirm(false)}>
          <p className="text-sm">
            Save {readyRows.length} {model.label.toLowerCase()} to {ws.name}
            {branchRequired && selectedBranch
              ? ` · ${selectedBranch.name} (${selectedBranch.code})`
              : ""}
            ? All records will be saved together, or none.
          </p>
          <Button
            disabled={
              !editable ||
              busy ||
              branchBlocked ||
              checking ||
              !!lookupError ||
              errors.length > 0 ||
              (!!documentSource && !documentVerified)
            }
            onClick={async () => {
              if (branchBlocked || (documentSource && !documentVerified)) return;
              setBusy(true);
              try {
                const importRows = branchRequired
                  ? assignProductImportBranch(
                      readyRows.map((row) => ({
                        ...row,
                        unit_of_measurement: normalizeProductUnit(row["unit_of_measurement"] ?? ""),
                      })),
                      selectedBranch,
                    )
                  : readyRows;
                const result = await EntryService.import(
                  ws.id,
                  module,
                  importRows,
                  file?.name ?? "spreadsheet",
                );
                setConfirm(false);
                setNoticeTone(result.status === "completed" ? "success" : "error");
                setNotice(
                  result.status === "completed"
                    ? `${result.successful_count} records imported. No failed records.`
                    : `No records saved. ${result.error}`,
                );
                if (result.status === "completed") {
                  if (excluded.size)
                    setNotice(
                      `${result.successful_count} records imported. ${excluded.size} skipped rows were not saved — fix them in your file and import them again.`,
                    );
                  setExcluded(new Set());
                  setRows([]);
                  setHeaders([]);
                  setDocumentSource(null);
                  setDocumentVerified(false);
                }
                setBusy(false);
                await Promise.allSettled([
                  qc.invalidateQueries({ queryKey: ["import-history", ws.id] }),
                  qc.invalidateQueries({ queryKey: ["entry", ws.id] }),
                  qc.invalidateQueries({ queryKey: ["entry-refs", ws.id] }),
                  qc.invalidateQueries({ queryKey: ["ws", ws.id] }),
                ]);
              } catch (e) {
                setNoticeTone("error");
                setNotice(importErrorMessage(e, "Import failed"));
              } finally {
                setBusy(false);
                setConfirm(false);
              }
            }}
          >
            {busy ? "Importing…" : "Confirm import"}
          </Button>
        </Modal>
      )}
      <h3 className="font-bold">Import history</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b border-border">
              <th className="p-2">Date</th>
              <th>File</th>
              <th>Module</th>
              <th>Saved</th>
              <th>Failed</th>
              <th>Result</th>
            </tr>
          </thead>
          <tbody>
            {history.map((h) => (
              <tr key={h.id} className="border-b border-border">
                <td className="p-2">{new Date(h.created_at).toLocaleDateString()}</td>
                <td>{h.file_name}</td>
                <td>{h.module}</td>
                <td>{h.successful_count}</td>
                <td>{h.failed_count}</td>
                <td>
                  {h.status}
                  {h.error_message && ` · ${h.error_message}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
