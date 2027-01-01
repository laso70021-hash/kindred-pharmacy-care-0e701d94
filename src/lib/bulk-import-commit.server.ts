import { randomUUID } from "node:crypto";
import { bulkRowErrors, type BulkRow, validBulkDate } from "./bulk-import";
import {
  bulkTx,
  ownBulkJob,
  bulkEvent,
  type BulkContext,
  type BulkTx,
} from "./bulk-import-context.server";
import { importReferences } from "./bulk-import-review.server";
import { matchBulkProduct } from "./bulk-import-matching";

async function receipt(
  tx: BulkTx,
  pid: string,
  branch: string,
  product: string,
  qty: number,
  cost: number,
  batch: string,
  expiry: string,
  job: string,
  actor: string,
) {
  const [saved] =
    await tx`insert into public.inventory_batches(pharmacy_id,branch_id,product_id,batch_number,quantity,cost_per_unit,expiry_date,received_date) values(${pid}::uuid,${branch}::uuid,${product}::uuid,${batch},${qty},${cost},${expiry}::date,current_date) returning *`;
  if (!saved) throw new Error("Could not save receipt");
  const [movement] =
    await tx`insert into public.stock_movements(pharmacy_id,product_id,batch_id,movement_type,quantity,reference_id,notes,created_by) values(${pid}::uuid,${product}::uuid,${saved["id"]}::uuid,'stock_in',${qty},${job}::uuid,'Reviewed bulk import receipt',${actor}::uuid) returning id`;
  const [canonical] =
    await tx`select to_jsonb(b) snap from public.inventory_batches b where id=${saved["id"]}::uuid`;
  return { batch: canonical?.["snap"] as typeof saved, movement: String(movement?.["id"]) };
}
export async function commitBulkImport(context: BulkContext, id: string) {
  return bulkTx(context, async (tx) => {
    const job = await ownBulkJob(tx, id, true, true);
    if (job.status === "committed") return job.summary_json;
    if (!["review", "partial"].includes(job.status))
      throw new Error("This import is not ready to commit");
    await tx`select pg_advisory_xact_lock(hashtext(${job.pharmacy_id + "bulk-commit"}))`;
    if (job.fingerprint) {
      await tx`select set_config('afyadawa.rpc_definer','on',true)`;
      const [previous] =
        await tx`select id from public.bulk_import_jobs where pharmacy_id=${job.pharmacy_id}::uuid and branch_id=${job.branch_id}::uuid and fingerprint=${job.fingerprint} and id<>${id}::uuid and committed_at is not null and undone_at is null limit 1`;
      await tx`select set_config('afyadawa.rpc_definer','off',true)`;
      if (previous)
        throw new Error(
          "This file has already been imported into this branch. Open its history instead.",
        );
    }
    const refs = await importReferences(tx, job.pharmacy_id, job.branch_id);
    const rows =
      (await tx`select * from public.bulk_import_rows where job_id=${id}::uuid and sheet_name=${job.selected_sheet} and status='review' order by row_index for update`) as unknown as BulkRow[];
    let saved = 0,
      held = 0,
      received = 0,
      skipped = 0,
      failed = 0;
    // Explicit authorization above is the only entry into this narrow, server-owned
    // transaction. No SQL/column/table names or product ids are accepted from the UI.
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    for (const row of rows) {
      if (row.mode === "skip") {
        await tx`update public.bulk_import_rows set status='skipped' where id=${row.id}::uuid`;
        skipped++;
        continue;
      }
      const errors = bulkRowErrors(row, refs.categories, refs.branchCode);
      if (Object.keys(errors).length) {
        await tx`update public.bulk_import_rows set errors_json=${JSON.stringify(errors)}::text::jsonb where id=${row.id}::uuid`;
        failed++;
        continue;
      }
      const v = row.values_json,
        match = matchBulkProduct(v, refs.products);
      if (
        (row.mode === "new" && match.kind !== "none") ||
        (row.mode === "update_stock" &&
          (!match.product || match.product.id !== row.existing_product_id))
      ) {
        await tx`update public.bulk_import_rows set mode='unresolved',existing_product_id=${match.product?.id ?? null}::uuid,match_label=${match.product?.name ?? "Review possible matches"},errors_json='{"name":"Product catalog changed. Review the match again."}'::jsonb where id=${row.id}::uuid`;
        failed++;
        continue;
      }
      let product = row.existing_product_id;
      if (row.mode === "new") {
        // Check the complete tenant identity under the commit lock, even if another
        // branch's product was correctly hidden from this user's review catalog.
        const [conflict] =
          await tx`select id from public.products p where p.pharmacy_id=${job.pharmacy_id}::uuid and p.merged_into is null and (not exists(select 1 from public.pharmacies ph where ph.id=p.pharmacy_id and ph.business_type='pharmacy') or p.branch_id=${job.branch_id}::uuid) and ((${v.barcode}<>'' and p.barcode=${v.barcode}) or (${v.sku}<>'' and lower(p.sku)=lower(${v.sku})) or afyadawa_private.product_compatible(to_jsonb(p),${JSON.stringify(v)}::text::jsonb)) limit 1`;
        if (conflict) {
          await tx`update public.bulk_import_rows set errors_json='{"name":"A product already exists outside this review. Ask a business-wide stock manager to match it."}'::jsonb where id=${row.id}::uuid`;
          failed++;
          continue;
        }
        const [category] =
          await tx`select id from public.categories where pharmacy_id=${job.pharmacy_id}::uuid and name=${v.category_name} and is_active`;
        const [supplier] = v.supplier_name
          ? await tx`select id from public.suppliers where pharmacy_id=${job.pharmacy_id}::uuid and lower(name)=lower(${v.supplier_name}) limit 1`
          : [];
        if (v.supplier_name && !supplier) {
          await tx`update public.bulk_import_rows set errors_json='{"supplier_name":"Choose an existing supplier or clear this optional field."}'::jsonb where id=${row.id}::uuid`;
          failed++;
          continue;
        }
        product = randomUUID();
        await tx`insert into public.products(id,pharmacy_id,branch_id,category_id,name,generic_name,brand_name,description,sku,barcode,dosage_form,strength,unit_of_measurement,packaging,cost_price,selling_price,min_stock_level,supplier_id,is_prescription_required,is_active)
    values(${product}::uuid,${job.pharmacy_id}::uuid,case when exists(select 1 from public.pharmacies ph where ph.id=${job.pharmacy_id}::uuid and ph.business_type='pharmacy') then ${job.branch_id}::uuid else null end,${category?.["id"]}::uuid,${v.name},${v.generic_name || null},${v.brand_name || null},${v.description || null},${v.sku || "BI-" + row.id.slice(0, 18)},${v.barcode || null},${v.dosage_form || null},${v.strength || null},${v.unit_of_measurement || "piece"},${v.packaging || null},${Number(v.cost_price)},${Number(v.selling_price)},${Number(v.min_stock_level || 0)},${supplier?.["id"] ?? null}::uuid,${v.is_prescription_required === "true"},${v.is_active !== "false"})`;
        refs.products.push({
          id: product,
          name: v.name,
          sku: v.sku,
          barcode: v.barcode,
          strength: v.strength,
          dosage_form: v.dosage_form,
          unit_of_measurement: v.unit_of_measurement,
          packaging: v.packaging,
          cost_price: Number(v.cost_price),
          selling_price: Number(v.selling_price),
        });
      }
      if (!product) throw new Error("Product matching was not completed");
      await tx`select id from public.products where id=${product}::uuid and pharmacy_id=${job.pharmacy_id}::uuid for update`;
      const qty = Number(v.quantity);
      let batch: Record<string, unknown> | null = null,
        movements: string[] = [];
      if (qty > 0 && v.batch_number && v.expiry_date) {
        const result = await receipt(
          tx,
          job.pharmacy_id,
          job.branch_id,
          product,
          qty,
          Number(v.cost_price),
          v.batch_number,
          v.expiry_date,
          id,
          context.actor.id,
        );
        batch = result.batch;
        movements = [result.movement];
        received++;
      } else if (qty > 0) {
        await tx`insert into public.bulk_import_receipts(job_id,row_id,pharmacy_id,branch_id,product_id,quantity,cost_price,batch_number,expiry_date) values(${id}::uuid,${row.id}::uuid,${job.pharmacy_id}::uuid,${job.branch_id}::uuid,${product}::uuid,${qty},${Number(v.cost_price)},${v.batch_number || null},${v.expiry_date || null}::date)`;
        held++;
      }
      const [snapshot] =
        await tx`select to_jsonb(p) snapshot from public.products p where id=${product}::uuid`;
      await tx`insert into public.bulk_import_commits(job_id,row_id,actor_id,product_id,batch_id,new_product,quantity,movement_ids,product_snapshot,batch_snapshot) values(${id}::uuid,${row.id}::uuid,${context.actor.id}::uuid,${product}::uuid,${batch ? String(batch["id"]) : null}::uuid,${row.mode === "new"},${qty},${movements}::uuid[],${JSON.stringify(snapshot?.["snapshot"])}::text::jsonb,${batch ? JSON.stringify(batch) : null}::text::jsonb)`;
      await tx`update public.bulk_import_rows set status='committed',created_product_id=${product}::uuid,created_batch_id=${batch ? String(batch["id"]) : null}::uuid,pending_quantity=${batch ? 0 : qty},revision=revision+1 where id=${row.id}::uuid`;
      saved++;
    }
    const [total] =
      await tx`select count(*) filter(where status='committed')::int saved,count(*) filter(where status='review')::int remaining from public.bulk_import_rows where job_id=${id}::uuid`;
    const summary = {
      saved: Number(total?.["saved"] ?? 0),
      remaining: Number(total?.["remaining"] ?? 0),
      lastSaved: saved,
      held,
      received,
      skipped,
      failed,
    };
    await tx`update public.bulk_import_jobs set status=${summary.remaining ? "partial" : "committed"},summary_json=${JSON.stringify(summary)}::text::jsonb,committed_at=coalesce(committed_at,now()),revision=revision+1,updated_at=now() where id=${id}::uuid`;
    await bulkEvent(tx, id, context.actor.id, "committed", summary);
    return summary;
  });
}
export async function receiveBulkPending(
  context: BulkContext,
  id: string,
  receiptId: string,
  batchNumber: string,
  expiry: string,
) {
  return bulkTx(context, async (tx) => {
    const job = await ownBulkJob(tx, id, true, true);
    if (!batchNumber.trim() || !validBulkDate(expiry))
      throw new Error("Enter the verified batch number and YYYY-MM-DD expiry");
    const [pending] =
      await tx`select * from public.bulk_import_receipts where id=${receiptId}::uuid and job_id=${id}::uuid for update`;
    if (!pending || pending["status"] === "cancelled") throw new Error("Receipt unavailable");
    if (pending["status"] === "received") return true;
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const [active] =
      await tx`select id from public.products where id=${pending["product_id"]}::uuid and pharmacy_id=${job.pharmacy_id}::uuid and is_active for update`;
    if (!active) throw new Error("Activate the product before receiving stock.");
    const result = await receipt(
      tx,
      job.pharmacy_id,
      job.branch_id,
      String(pending["product_id"]),
      Number(pending["quantity"]),
      Number(pending["cost_price"]),
      batchNumber.trim(),
      expiry,
      id,
      context.actor.id,
    );
    await tx`update public.bulk_import_receipts set status='received',batch_number=${batchNumber},expiry_date=${expiry}::date,batch_id=${result.batch["id"]}::uuid,received_at=now() where id=${receiptId}::uuid`;
    await tx`update public.bulk_import_commits set batch_id=${result.batch["id"]}::uuid,batch_snapshot=${JSON.stringify(result.batch)}::text::jsonb,movement_ids=ARRAY[${result.movement}::uuid] where row_id=${pending["row_id"]}::uuid`;
    await tx`update public.bulk_import_rows set created_batch_id=${result.batch["id"]}::uuid,pending_quantity=0 where id=${pending["row_id"]}::uuid`;
    await bulkEvent(tx, id, context.actor.id, "receipt_completed", { receiptId });
    return true;
  });
}
export async function undoBulkImport(context: BulkContext, id: string) {
  return bulkTx(context, async (tx) => {
    const job = await ownBulkJob(tx, id, true, true);
    if (job.undone_at) return true;
    if (!job.committed_at || Date.now() - Date.parse(job.committed_at) > 86400000)
      throw new Error("Undo is available for 24 hours after the first commit");
    await tx`select pg_advisory_xact_lock(hashtext(${job.pharmacy_id + "bulk-commit"}))`;
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    const commits =
      await tx`select * from public.bulk_import_commits where job_id=${id}::uuid and undone_at is null order by product_id for update`;
    for (const c of commits) {
      const [product] =
        await tx`select to_jsonb(p)=c.product_snapshot as unchanged from public.products p join public.bulk_import_commits c on c.product_id=p.id where c.id=${c["id"]}::uuid for update of p`;
      if (!product?.["unchanged"])
        throw new Error(
          "Undo blocked: an imported product has been edited. Use the audited stock adjustment workflow.",
        );
      const [touched] =
        await tx`select id from public.stock_movements where product_id=${c["product_id"]}::uuid and created_at>=${c["created_at"]}::timestamptz and not(id=any(${c["movement_ids"] as string[]}::uuid[])) limit 1`;
      if (touched) throw new Error("Undo blocked: stock movement has touched an imported product.");
      if (c["batch_id"]) {
        const [b] =
          await tx`select to_jsonb(b)=c.batch_snapshot as unchanged from public.inventory_batches b join public.bulk_import_commits c on c.batch_id=b.id where c.id=${c["id"]}::uuid for update of b`;
        if (!b?.["unchanged"]) throw new Error("Undo blocked: a received batch has changed.");
      }
    }
    await tx`select set_config('afyadawa.rpc_definer','off',true)`;
    // Keep stock correction authorization and reservation guards in the existing RPC.
    for (const c of commits) {
      if (c["batch_id"])
        await tx`select public.correct_batch_stock(${job.pharmacy_id}::uuid,${c["batch_id"]}::uuid,0,${"Undo reviewed import " + id})`;
    }
    await tx`select set_config('afyadawa.rpc_definer','on',true)`;
    for (const c of commits) {
      if (c["new_product"])
        await tx`update public.products set is_active=false,updated_at=now() where id=${c["product_id"]}::uuid and pharmacy_id=${job.pharmacy_id}::uuid`;
    }
    await tx`update public.bulk_import_receipts set status='cancelled' where job_id=${id}::uuid and status='pending'`;
    await tx`update public.bulk_import_commits set undone_at=now() where job_id=${id}::uuid and undone_at is null`;
    await tx`update public.bulk_import_rows set status='undone' where job_id=${id}::uuid and status='committed'`;
    await tx`update public.bulk_import_jobs set status='undone',undone_at=now(),revision=revision+1 where id=${id}::uuid`;
    await bulkEvent(tx, id, context.actor.id, "undone");
    return true;
  });
}
