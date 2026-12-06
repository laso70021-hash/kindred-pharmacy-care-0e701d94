DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
-- A physical quarantine label is not a substitute for a verified quality hold.
DO $$ DECLARE d text;BEGIN
 d:=pg_get_functiondef('public.place_warehouse_batch(uuid,uuid,integer,uuid)'::regprocedure);
 d:=replace(d,'IF NOT l.is_active OR l.kind<>''bin'' THEN', 'IF l.storage_class=''quarantine'' AND b.quality_status=''released'' AND b.expiry_date>=current_date THEN RAISE EXCEPTION ''Place this stock on a quality hold before assigning it to quarantine''; END IF; IF NOT l.is_active OR l.kind<>''bin'' THEN');
 EXECUTE d;
END $$;
CREATE FUNCTION afyadawa_private.guard_quarantine_release() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN
 IF NEW.quality_status='released' AND NEW.expiry_date>=current_date AND EXISTS(SELECT 1 FROM afyadawa_private.batch_locations bl JOIN afyadawa_private.warehouse_locations l ON l.id=bl.location_id WHERE bl.batch_id=NEW.id AND l.storage_class='quarantine') THEN RAISE EXCEPTION 'Remove quarantine placements before releasing this batch to saleable stock'; END IF;RETURN NEW;END $$;
REVOKE ALL ON FUNCTION afyadawa_private.guard_quarantine_release() FROM PUBLIC;
CREATE TRIGGER guard_warehouse_quarantine_release BEFORE UPDATE OF quality_status,expiry_date ON inventory_batches FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_quarantine_release();
CREATE OR REPLACE FUNCTION afyadawa_private.guard_product_storage() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN
 IF TG_OP='INSERT' THEN IF NEW.storage_requirement<>'unknown' THEN RAISE EXCEPTION 'Create the product, then verify its storage requirement using the authorized action' USING ERRCODE='42501'; END IF;RETURN NEW;END IF;
 IF NEW.storage_requirement IS DISTINCT FROM OLD.storage_requirement AND (current_setting('afyadawa.rpc_definer',true) IS DISTINCT FROM 'on' OR current_setting('afyadawa.storage_product',true) IS DISTINCT FROM NEW.id::text) THEN RAISE EXCEPTION 'Use the authorized product storage requirement action' USING ERRCODE='42501'; END IF;RETURN NEW;END $$;
DROP TRIGGER guard_product_storage_requirement ON products;
CREATE TRIGGER guard_product_storage_requirement BEFORE INSERT OR UPDATE OF storage_requirement ON products FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_product_storage();
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='place_warehouse_batch' THEN f||jsonb_build_object('definition',pg_get_functiondef('public.place_warehouse_batch(uuid,uuid,integer,uuid)'::regprocedure)) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
