-- One operational identity per medicine/strength/unit/pack, per business.
-- Preserve source records and batch IDs: no quantity, price or expiry is invented.
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
ALTER TABLE public.products ADD COLUMN merged_into uuid REFERENCES public.products(id);
ALTER TABLE public.products ADD CONSTRAINT product_not_self_merged CHECK(merged_into IS DISTINCT FROM id);
CREATE INDEX products_canonical_lookup ON public.products(pharmacy_id) WHERE merged_into IS NULL;
CREATE TABLE afyadawa_private.product_identifiers(
 pharmacy_id uuid NOT NULL REFERENCES pharmacies(id),identifier text NOT NULL,product_id uuid NOT NULL REFERENCES products(id),created_at timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(pharmacy_id,identifier)
);
ALTER TABLE afyadawa_private.product_identifiers ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON afyadawa_private.product_identifiers FROM PUBLIC;

CREATE FUNCTION afyadawa_private.product_token(v text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT regexp_replace(regexp_replace(lower(normalize(coalesce(v,''),NFKC)),'[[:space:]]+',' ','g'),'([0-9]) (mg|mcg|ml|g|kg|iu)(\M)','\1\2\3','g')
$$;
CREATE FUNCTION afyadawa_private.product_unit(v text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT coalesce(('{"boxes":"box","tabs":"tablet","tab":"tablet","tablets":"tablet","caps":"capsule","capsules":"capsule","bottles":"bottle","btl":"bottle","packs":"pack","pcs":"piece","pieces":"piece"}'::jsonb)->>lower(trim(v)),lower(trim(coalesce(v,''))))
$$;
CREATE FUNCTION afyadawa_private.product_core(v jsonb) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_array(trim(afyadawa_private.product_token(v->>'name')),replace(afyadawa_private.product_token(v->>'strength'),' ',''),afyadawa_private.product_unit(v->>'unit_of_measurement'))
$$;
CREATE FUNCTION afyadawa_private.product_compatible(a jsonb,b jsonb) RETURNS boolean LANGUAGE sql IMMUTABLE SET search_path=public,pg_temp AS $$
 SELECT afyadawa_private.product_core(a)=afyadawa_private.product_core(b) AND NOT EXISTS(
 SELECT 1 FROM unnest(ARRAY['dosage_form','packaging','brand_name','generic_name']) k
 WHERE trim(coalesce(a->>k,''))<>'' AND trim(coalesce(b->>k,''))<>''
 AND NOT (k IN ('brand_name','generic_name') AND (afyadawa_private.product_token(a->>k)=afyadawa_private.product_token(a->>'name') OR afyadawa_private.product_token(b->>k)=afyadawa_private.product_token(b->>'name')))
 AND trim(afyadawa_private.product_token(a->>k))<>trim(afyadawa_private.product_token(b->>k)))
$$;
CREATE FUNCTION afyadawa_private.canonical_product(v uuid) RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT coalesce(merged_into,id) FROM public.products WHERE id=v
$$;
CREATE FUNCTION afyadawa_private.match_product(_pharmacy uuid,_row jsonb,_except uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE matches uuid[];
BEGIN
 SELECT array_agg(id ORDER BY id) INTO matches FROM products p WHERE p.pharmacy_id=_pharmacy AND p.merged_into IS NULL AND p.id IS DISTINCT FROM _except AND afyadawa_private.product_compatible(to_jsonb(p),_row);
 IF cardinality(matches)>1 THEN RAISE EXCEPTION 'Product identity is ambiguous. Verify strength, dosage form and pack before adding stock.'; END IF;
 RETURN matches[1];
END $$;

-- Consolidate only groups whose supplied identity attributes all agree. Missing
-- attributes never bridge two conflicting variants. Uncertain groups stay separate.
DO $$ DECLARE group_row record; winner uuid; duplicate record; prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); before_qty bigint; after_qty bigint;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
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
   UPDATE products SET merged_into=winner,is_active=false,updated_at=now() WHERE id=duplicate.id;
   INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(group_row.pharmacy_id,NULL,'product_identity_consolidated','product',duplicate.id::text,jsonb_build_object('canonical_product_id',winner,'source',duplicate.snapshot,'reason','Equivalent medicine identity; original batch quantities, prices and expiries preserved'));
  END LOOP;
 END LOOP;
 SELECT coalesce(sum(quantity),0) INTO after_qty FROM inventory_batches;
 IF before_qty<>after_qty THEN RAISE EXCEPTION 'Product consolidation changed stock quantity'; END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);
END $$;

CREATE FUNCTION afyadawa_private.guard_product_identity() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); found_id uuid; existing_sku text;
BEGIN
 IF TG_OP='INSERT' AND NEW.merged_into IS NOT NULL THEN RAISE EXCEPTION 'Product identity links are server-owned'; END IF;
 IF TG_OP='UPDATE' AND NEW.merged_into IS DISTINCT FROM OLD.merged_into THEN RAISE EXCEPTION 'Product identity links are server-owned'; END IF;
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
CREATE TRIGGER products_identity_guard BEFORE INSERT OR UPDATE ON public.products FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_product_identity();

-- Old SKUs and persisted draft IDs remain valid references to the one identity.
CREATE FUNCTION afyadawa_private.route_product_reference() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); original uuid; target uuid; source_pharmacy uuid; target_pharmacy uuid;
BEGIN
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 original:=(to_jsonb(NEW)->>TG_ARGV[0])::uuid;
 SELECT pharmacy_id,coalesce(merged_into,id) INTO source_pharmacy,target FROM products WHERE id=original;
 IF target IS DISTINCT FROM original AND target IS NOT NULL THEN
  SELECT pharmacy_id INTO target_pharmacy FROM products WHERE id=target;
  IF target_pharmacy IS DISTINCT FROM source_pharmacy THEN RAISE EXCEPTION 'Cross-business identity link refused'; END IF;
  NEW:=jsonb_populate_record(NEW,jsonb_build_object(TG_ARGV[0],target));
 END IF;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN NEW;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['inventory_batches','stock_movements','stock_transfer_items','bulk_import_receipts','procurement_request_items'] LOOP
  EXECUTE format('CREATE TRIGGER canonical_product_reference BEFORE INSERT OR UPDATE OF product_id ON public.%I FOR EACH ROW EXECUTE FUNCTION afyadawa_private.route_product_reference(''product_id'')',t);
 END LOOP;
 CREATE TRIGGER canonical_supplier_product_reference BEFORE INSERT OR UPDATE OF supplier_product_id ON wholesale_order_items FOR EACH ROW EXECUTE FUNCTION afyadawa_private.route_product_reference('supplier_product_id');
 CREATE TRIGGER canonical_supplier_product_reference BEFORE INSERT OR UPDATE OF supplier_product_id ON procurement_request_items FOR EACH ROW EXECUTE FUNCTION afyadawa_private.route_product_reference('supplier_product_id');
END $$;

-- Reuse the same matching rules on receipt; no cross-tenant stock is pooled.
CREATE OR REPLACE FUNCTION afyadawa_private.receiving_product_match(_buyer uuid,_source uuid) RETURNS uuid LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE sp products; BEGIN
 SELECT * INTO sp FROM products WHERE id=afyadawa_private.canonical_product(_source);
 IF NOT FOUND THEN RAISE EXCEPTION 'Source product not found'; END IF;
 RETURN afyadawa_private.match_product(_buyer,to_jsonb(sp));
END $$;

-- Keep the established permission/branch/receipt transaction implementation.
-- Only the insert branch now reuses a verified matching product identity.
DO $$ DECLARE definition text; needle text; replacement text; BEGIN
 SELECT pg_get_functiondef('afyadawa_auth_impl.source_b7f4b280b6c8bb6a91db(uuid,text,jsonb,uuid)'::regprocedure) INTO definition;
 needle:='IF _id IS NULL THEN'||chr(10)||'   INSERT INTO products(';
 replacement:='IF _id IS NULL THEN'||chr(10)||'   v_id:=afyadawa_private.match_product(_pharmacy,_row);'||chr(10)||'   IF v_id IS NULL THEN'||chr(10)||'   INSERT INTO products(';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review product entry implementation before identity migration'; END IF;
 definition:=replace(definition,needle,replacement);
 needle:='RETURNING id INTO v_id;'||chr(10)||'  ELSE'||chr(10)||'   UPDATE products SET name=';
 replacement:='RETURNING id INTO v_id;'||chr(10)||'   ELSE'||chr(10)||'    IF nullif(trim(_row->>''sku''),'''') IS NOT NULL THEN'||chr(10)||'     IF EXISTS(SELECT 1 FROM products WHERE pharmacy_id=_pharmacy AND lower(trim(sku))=lower(trim(_row->>''sku'')) AND afyadawa_private.canonical_product(id)<>v_id) OR EXISTS(SELECT 1 FROM afyadawa_private.product_identifiers WHERE pharmacy_id=_pharmacy AND identifier=lower(trim(_row->>''sku'')) AND product_id<>v_id) THEN RAISE EXCEPTION ''SKU belongs to a different product identity''; END IF;'||chr(10)||'     INSERT INTO afyadawa_private.product_identifiers(pharmacy_id,identifier,product_id) VALUES(_pharmacy,lower(trim(_row->>''sku'')),v_id) ON CONFLICT DO NOTHING;'||chr(10)||'    END IF;'||chr(10)||'   END IF;'||chr(10)||'  ELSE'||chr(10)||'   UPDATE products SET name=';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review product entry insert boundary'; END IF;
 definition:=replace(definition,needle,replacement);
 needle:='SELECT id INTO v_product FROM products WHERE pharmacy_id=_pharmacy AND lower(sku)=lower(_row->>''product_sku'');';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review batch SKU lookup before identity migration'; END IF;
 replacement:='SELECT afyadawa_private.canonical_product(id) INTO v_product FROM products WHERE pharmacy_id=_pharmacy AND lower(sku)=lower(_row->>''product_sku''); IF v_product IS NULL THEN SELECT product_id INTO v_product FROM afyadawa_private.product_identifiers WHERE pharmacy_id=_pharmacy AND identifier=lower(trim(_row->>''product_sku'')); END IF;';
 EXECUTE replace(definition,needle,replacement);
 SELECT pg_get_functiondef('public.workspace_products(uuid,uuid[],boolean,integer,integer)'::regprocedure) INTO definition;
 IF strpos(definition,'WHERE p.pharmacy_id=_pharmacy AND (')=0 THEN RAISE EXCEPTION 'Review workspace product visibility implementation'; END IF;
 EXECUTE replace(definition,'WHERE p.pharmacy_id=_pharmacy AND (','WHERE p.pharmacy_id=_pharmacy AND p.merged_into IS NULL AND (');
END $$;

REVOKE ALL ON FUNCTION afyadawa_private.product_token(text),afyadawa_private.product_unit(text),afyadawa_private.product_core(jsonb),afyadawa_private.product_compatible(jsonb,jsonb),afyadawa_private.canonical_product(uuid),afyadawa_private.match_product(uuid,jsonb,uuid),afyadawa_private.guard_product_identity(),afyadawa_private.route_product_reference() FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'schema'='public' AND f->>'name'='workspace_products' THEN f||jsonb_build_object('definition',pg_get_functiondef('public.workspace_products(uuid,uuid[],boolean,integer,integer)'::regprocedure)) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
