-- Forward normalization for legacy placeholder values. Never rewrites 0058.
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
CREATE OR REPLACE FUNCTION afyadawa_private.product_token(v text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT CASE WHEN lower(trim(coalesce(v,''))) IN ('unknown','not specified','n/a','null','-','—') THEN '' ELSE regexp_replace(regexp_replace(lower(normalize(coalesce(v,''),NFKC)),'[[:space:]]+',' ','g'),'([0-9]) (mg|mcg|ml|g|kg|iu)(\M)','\1\2\3','g') END
$$;
CREATE OR REPLACE FUNCTION afyadawa_private.guard_product_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); found_id uuid; existing_sku text;
BEGIN
 IF TG_OP='INSERT' AND NEW.merged_into IS NOT NULL THEN RAISE EXCEPTION 'Product identity links are server-owned'; END IF;
 IF TG_OP='UPDATE' AND NEW.merged_into IS DISTINCT FROM OLD.merged_into AND NOT (coalesce(current_setting('afyadawa.product_consolidation',true),'off')='on' AND auth.uid() IS NULL) THEN RAISE EXCEPTION 'Product identity links are server-owned'; END IF;
 IF NEW.merged_into IS NOT NULL THEN
  IF NEW.is_active OR (TG_OP='UPDATE' AND (NEW.name,NEW.strength,NEW.dosage_form,NEW.packaging,NEW.unit_of_measurement) IS DISTINCT FROM (OLD.name,OLD.strength,OLD.dosage_form,OLD.packaging,OLD.unit_of_measurement)) THEN RAISE EXCEPTION 'This product was consolidated. Use the existing canonical product.'; END IF;
  RETURN NEW;
 END IF;
 IF auth.uid() IS NOT NULL AND NOT (user_belongs_to_pharmacy(NEW.pharmacy_id) OR is_platform_admin()) THEN RAISE EXCEPTION 'Product business access denied' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM pg_advisory_xact_lock(hashtextextended(NEW.pharmacy_id::text||afyadawa_private.product_core(to_jsonb(NEW))::text,731));
 found_id:=afyadawa_private.match_product(NEW.pharmacy_id,to_jsonb(NEW),NEW.id);
 IF found_id IS NOT NULL THEN
  SELECT sku INTO existing_sku FROM products WHERE id=found_id;
  RAISE EXCEPTION 'This medicine, strength and pack already exist (SKU %). Add stock to that product instead of creating a duplicate.',coalesce(existing_sku,found_id::text) USING ERRCODE='23505';
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN NEW;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
DO $$ DECLARE group_row record; winner uuid; duplicate record; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); before_qty bigint; after_qty bigint;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM set_config('afyadawa.product_consolidation','on',true);
 DROP TABLE IF EXISTS pg_temp.canonical_candidates;
 SELECT coalesce(sum(quantity),0) INTO before_qty FROM inventory_batches;
 CREATE TEMP TABLE canonical_candidates ON COMMIT DROP AS
 SELECT p.id,p.pharmacy_id,p.is_active,p.created_at,p.dosage_form,p.packaging,p.brand_name,p.storage_requirement,to_jsonb(p) snapshot,afyadawa_private.product_core(to_jsonb(p)) core,
 EXISTS(SELECT 1 FROM inventory_batches b JOIN afyadawa_private.continuity_reservations r ON r.batch_id=b.id WHERE b.product_id=p.id AND r.quantity>0) protected
 FROM products p WHERE merged_into IS NULL;
 CREATE INDEX ON canonical_candidates(pharmacy_id,core);
 FOR group_row IN SELECT pharmacy_id,core FROM canonical_candidates GROUP BY pharmacy_id,core HAVING count(*)>1 LOOP
  -- Signed offline stock certificates cannot be rebound. Keep that product as
  -- the canonical identity; multiple protected identities need reconciliation.
  IF (SELECT count(*) FROM canonical_candidates p WHERE p.pharmacy_id=group_row.pharmacy_id AND p.core=group_row.core AND protected)>1 THEN CONTINUE; END IF;
  IF EXISTS(SELECT 1 FROM canonical_candidates a JOIN canonical_candidates b ON a.pharmacy_id=b.pharmacy_id AND a.core=b.core AND a.id<>b.id WHERE a.pharmacy_id=group_row.pharmacy_id AND a.core=group_row.core AND (NOT afyadawa_private.product_compatible(a.snapshot,b.snapshot) OR (a.storage_requirement<>'unknown' AND b.storage_requirement<>'unknown' AND a.storage_requirement<>b.storage_requirement))) THEN CONTINUE; END IF;
  SELECT id INTO winner FROM canonical_candidates p WHERE pharmacy_id=group_row.pharmacy_id AND p.core=group_row.core
   ORDER BY protected DESC,is_active DESC, ((nullif(dosage_form,'') IS NOT NULL)::int+(nullif(packaging,'') IS NOT NULL)::int+(nullif(brand_name,'') IS NOT NULL)::int+(storage_requirement<>'unknown')::int) DESC,created_at,id LIMIT 1;
  FOR duplicate IN SELECT * FROM canonical_candidates p WHERE pharmacy_id=group_row.pharmacy_id AND p.core=group_row.core AND id<>winner ORDER BY id LOOP
   -- Reservations and wholesale allocations keep their original batch IDs.
   UPDATE inventory_batches SET product_id=winner WHERE product_id=duplicate.id;
   UPDATE stock_movements SET product_id=winner WHERE product_id=duplicate.id;
   UPDATE stock_transfer_items SET product_id=winner WHERE product_id=duplicate.id;
   UPDATE bulk_import_receipts SET product_id=winner WHERE product_id=duplicate.id AND status='pending';
   UPDATE wholesale_order_items SET supplier_product_id=winner WHERE supplier_product_id=duplicate.id;
   UPDATE procurement_request_items SET supplier_product_id=winner WHERE supplier_product_id=duplicate.id;
   UPDATE procurement_request_items SET product_id=winner WHERE product_id=duplicate.id;
   UPDATE afyadawa_private.product_identifiers SET product_id=winner WHERE product_id=duplicate.id;
   UPDATE products SET merged_into=winner WHERE merged_into=duplicate.id;
   UPDATE products SET merged_into=winner,is_active=false,updated_at=now() WHERE id=duplicate.id;
   INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(group_row.pharmacy_id,NULL,'product_identity_consolidated','product',duplicate.id::text,jsonb_build_object('canonical_product_id',winner,'source',duplicate.snapshot,'reason','Equivalent medicine identity; original batch quantities, prices and expiries preserved'));
  END LOOP;
 END LOOP;
 SELECT coalesce(sum(quantity),0) INTO after_qty FROM inventory_batches;
 IF before_qty<>after_qty THEN RAISE EXCEPTION 'Product consolidation changed stock quantity'; END IF;
 PERFORM set_config('afyadawa.product_consolidation','off',true);
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
END $$;
