import { createHash, randomUUID } from "node:crypto";
import {
  BULK_KEYS,
  BULK_LIMITS,
  bulkRowErrors,
  learnedMarkup,
  learnedQuantity,
  suggestedSellingPrice,
  mappedBulkRow,
  normalizeBulkValue,
  emptyBulkValues,
  applyBulkProductDefaults,
  type BulkField,
  type BulkMapping,
  type BulkMeta,
  type BulkRow,
  type BulkSheet,
} from "./bulk-import";
import {
  authorizeBulk,
  bulkEvent,
  bulkTx,
  ownBulkJob,
  publicBulkJob,
  type BulkContext,
  type BulkTx,
} from "./bulk-import-context.server";
import { matchBulkProduct, type BulkProduct } from "./bulk-import-matching";
import { parseBulkText } from "./bulk-import-parse.server";

export async function importReferences(tx: BulkTx, pid: string, branch: string) {
  const categories =
    await tx`select name from public.categories where pharmacy_id=${pid}::uuid and is_active order by name`;
  const [location] =
    await tx`select code from public.branches where id=${branch}::uuid and pharmacy_id=${pid}::uuid`;
  // Scope was checked before this server-owned catalog read. The SQL workspace contract
  // masks prices for unauthorized callers; imports additionally require both price grants.
  const records: Record<string, unknown>[] = [];
  for (let start = 0; start < 100000; start += 1000) {
    const page =
      await tx`select public.workspace_products(${pid}::uuid,ARRAY[${branch}::uuid],false,${start},${start + 999}) item`;
    records.push(...page);
    if (page.length < 1000) break;
  }
  return {
    categories: categories.map((r) => String(r["name"])),
    branchCode: String(location?.["code"] ?? ""),
    products: records.map((r) => r["item"]) as unknown as BulkProduct[],
  };
}
export async function stageBulkSheet(
  tx: BulkTx,
  job: { id: string; pharmacy_id: string; branch_id: string; created_at?: string },
  sheet: BulkSheet,
) {
  const refs = await importReferences(tx, job.pharmacy_id, job.branch_id);
  const seen = new Set<string>();
  const prepared = [];
  for (const [index, cells] of sheet.rows.entries()) {
    const { values, meta } = mappedBulkRow(
      cells,
      sheet.mapping,
      refs.branchCode,
      `${sheet.name}:${index + 2}`,
      job.created_at ? new Date(job.created_at) : new Date(),
    );
    for (const field of BULK_KEYS) {
      const sourceEvidence = sheet.cellEvidence?.[index]?.[field];
      if (sourceEvidence && meta[field]?.source !== 'default') meta[field] = sourceEvidence;
    }
    const match = matchBulkProduct(values, refs.products);
    const identity = JSON.stringify(BULK_KEYS.map((field) => values[field].trim()));
    const duplicate = !!values.name.trim() && seen.has(identity.toLowerCase());
    seen.add(identity.toLowerCase());
    const mode = duplicate ? "skip" : match.kind === "none" ? "new" : "unresolved";
    const errors = bulkRowErrors({ values_json: values, mode }, refs.categories, refs.branchCode);
    prepared.push({
      row_index: index,
      values_json: values,
      meta_json: meta,
      mode,
      existing_product_id: match.product?.id ?? null,
      match_label: duplicate ? "Duplicate row in this worksheet" : (match.product?.name ?? null),
      errors_json: errors,
    });
  }
  for (let from = 0; from < prepared.length; from += 200) {
    await tx`insert into public.bulk_import_rows(job_id,sheet_name,row_index,values_json,meta_json,mode,existing_product_id,match_label,errors_json,enrichment_pending)
 select ${job.id}::uuid,${sheet.name},r.*,true from jsonb_to_recordset(${JSON.stringify(prepared.slice(from, from + 200))}::text::jsonb) as r(row_index integer,values_json jsonb,meta_json jsonb,mode text,existing_product_id uuid,match_label text,errors_json jsonb) on conflict(job_id,sheet_name,row_index) do nothing`;
  }
}
export async function createBulkJob(
  context: BulkContext,
  input: {
    pharmacyId: string;
    branchId: string;
    kind: "upload" | "paste" | "blank" | "google";
    name: string;
    size?: number | undefined;
    text?: string | undefined;
    url?: string;
    fingerprint?: string;
    sheets?: BulkSheet[];
  },
) {
  return bulkTx(context, async (tx) => {
    await authorizeBulk(tx, input.pharmacyId, input.branchId);
    if (
      input.kind === "upload" &&
      (!process.env["BULK_IMPORT_SCAN_URL"] || !process.env["BULK_IMPORT_SCAN_TOKEN"])
    )
      throw new Error(
        "File uploads need the platform scanner. Use Paste text or Blank sheet while the administrator connects it.",
      );
    await tx`select pg_advisory_xact_lock(hashtext(${input.pharmacyId + "bulk-rate"}))`;
    const [rate] =
      await tx`select count(*)::int n from public.bulk_import_jobs where pharmacy_id=${input.pharmacyId}::uuid and created_at>now()-interval '1 hour'`;
    if (Number(rate?.["n"]) >= 30)
      throw new Error(
        "This business has started 30 imports in the last hour. Please finish a current import first.",
      );
    const sheets: BulkSheet[] =
      input.sheets ??
      (input.kind === "blank"
        ? [
            {
              name: "Products",
              headers: [],
              rows: Array.from({ length: 6 }, () => []),
              mapping: [],
              warnings: [],
            },
          ]
        : input.kind === "paste"
          ? [parseBulkText(input.text ?? "")]
          : []);
    const fingerprint =
      input.fingerprint ??
      (input.kind === "paste"
        ? createHash("sha256")
            .update(input.text ?? "")
            .digest("hex")
        : null);
    const [job] =
      await tx`insert into public.bulk_import_jobs(pharmacy_id,branch_id,created_by,file_name,file_size,fingerprint,source_kind,status,source_json,parsed_json,selected_sheet,sheet_names,scan_status,step,progress)
   values(${input.pharmacyId}::uuid,${input.branchId}::uuid,${context.actor.id}::uuid,${input.name},${input.size ?? 0},${fingerprint},${input.kind},${sheets.length ? "review" : input.kind === "upload" ? "uploading" : "queued"},${JSON.stringify(input.url ? { url: input.url } : {})}::text::jsonb,${JSON.stringify(sheets)}::text::jsonb,${sheets[0]?.name ?? ""},${sheets.map((s) => s.name)},${sheets.length ? "not_applicable" : "pending"},${sheets.length ? 4 : 0},${sheets.length ? "Ready for review" : "Waiting for document"}) returning *`;
    if (!job) throw new Error("Could not create import");
    for (const sheet of sheets)
      await stageBulkSheet(
        tx,
        job as unknown as { id: string; pharmacy_id: string; branch_id: string },
        sheet,
      );
    await bulkEvent(tx, String(job["id"]), context.actor.id, "created", { kind: input.kind });
    return publicBulkJob(job as never);
  });
}
export async function selectBulkSheet(context: BulkContext, id: string, name: string) {
  return bulkTx(context, async (tx) => {
    const job = await ownBulkJob(tx, id, true, true);
    if (!job.sheet_names.includes(name)) throw new Error("Worksheet unavailable");
    await tx`update public.bulk_import_jobs set selected_sheet=${name},revision=revision+1 where id=${id}::uuid`;
    return true;
  });
}
export async function remapBulkSheet(context: BulkContext, id: string, mapping: BulkMapping[]) {
  return bulkTx(context, async (tx) => {
    const job = await ownBulkJob(tx, id, true, true);
    const sheet = job.parsed_json.find((s) => s.name === job.selected_sheet);
    if (!sheet) throw new Error("Worksheet unavailable");
    const [committed] =
      await tx`select count(*)::int n from public.bulk_import_commits where job_id=${id}::uuid`;
    if (Number(committed?.["n"]))
      throw new Error(
        "Column mapping cannot change after any rows are imported. Start a new import.",
      );
    const used = new Set<string>();
    for (const column of mapping) {
      if (
        column.source < 0 ||
        column.source >= sheet.headers.length ||
        (column.target && used.has(column.target))
      )
        throw new Error("Map each target field only once");
      if (column.target) used.add(column.target);
    }
    if (mapping.length !== sheet.headers.length)
      throw new Error("Map every source column or choose Skip");
    sheet.mapping = mapping.map((column) => ({ ...column, confidence: 1, userOverridden: true }));
    await tx`delete from public.bulk_import_rows where job_id=${id}::uuid and sheet_name=${sheet.name}`;
    await stageBulkSheet(tx, job, sheet);
    await tx`update public.bulk_import_jobs set parsed_json=${JSON.stringify(job.parsed_json)}::text::jsonb,revision=revision+1 where id=${id}::uuid`;
    await bulkEvent(tx, id, context.actor.id, "mapping_changed", { sheet: sheet.name });
    return true;
  });
}
export async function editBulkRows(
  context: BulkContext,
  id: string,
  edits: {
    id?: string | undefined;
    revision?: number | undefined;
    values: Partial<Record<BulkField, string>>;
    mode?: "new" | "update_stock" | "skip" | undefined;
    bulk?: boolean | undefined;
  }[],
) {
  return bulkTx(context, async (tx) => {
    const job = await ownBulkJob(tx, id, true, true);
    if (!["review", "partial"].includes(job.status))
      throw new Error("Wait until the document is ready for review");
    const refs = await importReferences(tx, job.pharmacy_id, job.branch_id);
    const examples = edits.some((e) => e.bulk)
      ? ((await tx`select values_json,meta_json from public.bulk_import_rows where job_id=${id}::uuid and sheet_name=${job.selected_sheet} and status='review'`) as unknown as BulkRow[])
      : [];
    const markup = learnedMarkup(examples),
      quantity = learnedQuantity(examples);
    const [count] =
      await tx`select count(*)::int n,max(row_index)::int last from public.bulk_import_rows where job_id=${id}::uuid and sheet_name=${job.selected_sheet}`;
    let next = Number(count?.["last"] ?? -1) + 1;
    for (const edit of edits) {
      let row: BulkRow | undefined;
      if (edit.id) {
        const found =
          await tx`select * from public.bulk_import_rows where id=${edit.id}::uuid and job_id=${id}::uuid and sheet_name=${job.selected_sheet} for update`;
        row = found[0] as unknown as BulkRow;
        if (!row || row.status !== "review" || row.revision !== edit.revision)
          throw new Error("A row changed in another session. Reload before editing.");
      }
      if (!row && next >= BULK_LIMITS.rows) throw new Error("Import at most 5,000 rows");
      const values = { ...(row?.values_json ?? emptyBulkValues(refs.branchCode)) };
      const meta: BulkMeta = { ...row?.meta_json };
      for (const key of BULK_KEYS) {
        if (edit.values[key] === undefined) continue;
        values[key] = normalizeBulkValue(key, edit.values[key]);
        meta[key] = {
          source: edit.bulk
            ? !row?.values_json[key] &&
              (meta[key]?.suggestion === values[key] ||
                (key === "quantity" && quantity === values[key]) ||
                (key === "selling_price" &&
                  markup !== null &&
                  values.cost_price !== "" &&
                  String(suggestedSellingPrice(Number(values.cost_price), markup)) === values[key]))
              ? "ai"
              : "user_bulk"
            : "user",
          original: meta[key]?.original ?? row?.values_json[key] ?? null,
          confidence: 1,
        };
      }
      applyBulkProductDefaults(values, meta, new Date(job.created_at));
      const match = matchBulkProduct(values, refs.products);
      let mode = row?.mode ?? "new";
      if (
        edit.values.name !== undefined ||
        edit.values.sku !== undefined ||
        edit.values.barcode !== undefined ||
        !row
      )
        mode = match.kind === "none" ? "new" : "unresolved";
      if (edit.mode) {
        if (edit.mode === "update_stock" && !match.product)
          throw new Error("Choose an unambiguous existing product before updating stock");
        if (edit.mode === "new" && match.kind !== "none")
          throw new Error("An existing product match needs Update stock or Skip");
        mode = edit.mode;
      }
      const errors = bulkRowErrors({ values_json: values, mode }, refs.categories, refs.branchCode);
      if (row)
        await tx`update public.bulk_import_rows set values_json=${JSON.stringify(values)}::text::jsonb,meta_json=${JSON.stringify(meta)}::text::jsonb,errors_json=${JSON.stringify(errors)}::text::jsonb,mode=${mode},existing_product_id=${match.product?.id ?? null}::uuid,match_label=${match.product?.name ?? null},enrichment_pending=${edit.values.name !== undefined || !!row.enrichment_pending},revision=revision+1,updated_at=now() where id=${row.id}::uuid`;
      else
        await tx`insert into public.bulk_import_rows(id,job_id,sheet_name,row_index,values_json,meta_json,errors_json,mode,existing_product_id,match_label,enrichment_pending) values(${randomUUID()}::uuid,${id}::uuid,${job.selected_sheet},${next++},${JSON.stringify(values)}::text::jsonb,${JSON.stringify(meta)}::text::jsonb,${JSON.stringify(errors)}::text::jsonb,${mode},${match.product?.id ?? null}::uuid,${match.product?.name ?? null},true)`;
    }
    await bulkEvent(tx, id, context.actor.id, "rows_edited", { count: edits.length });
    return true;
  });
}
export async function bulkHistory(context: BulkContext, pid: string, branch: string) {
  return bulkTx(
    context,
    async (tx) => {
      await authorizeBulk(tx, pid, branch, false);
      const rows =
        await tx`select id,pharmacy_id,branch_id,created_by,file_name,file_type,status,step,progress,revision,selected_sheet,sheet_names,summary_json,warnings_json,error_message,created_at,committed_at,undone_at,scan_status from public.bulk_import_jobs where pharmacy_id=${pid}::uuid and branch_id=${branch}::uuid and public.can_access_bulk_import(id,false) order by created_at desc limit 50`;
      return rows.map((row) => publicBulkJob(row as never));
    },
    true,
  );
}
