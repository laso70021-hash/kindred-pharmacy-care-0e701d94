DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
-- Table UPDATE permission must not bypass compatibility and product-scope checks.
CREATE FUNCTION afyadawa_private.guard_product_storage() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN
 IF NEW.storage_requirement IS DISTINCT FROM OLD.storage_requirement AND (current_setting('afyadawa.rpc_definer',true) IS DISTINCT FROM 'on' OR current_setting('afyadawa.storage_product',true) IS DISTINCT FROM NEW.id::text) THEN RAISE EXCEPTION 'Use the authorized product storage requirement action' USING ERRCODE='42501'; END IF;RETURN NEW;END $$;
REVOKE ALL ON FUNCTION afyadawa_private.guard_product_storage() FROM PUBLIC;
CREATE TRIGGER guard_product_storage_requirement BEFORE UPDATE OF storage_requirement ON products FOR EACH ROW EXECUTE FUNCTION afyadawa_private.guard_product_storage();
DO $$ DECLARE d text;BEGIN
 d:=pg_get_functiondef('public.set_product_storage_requirement(uuid,text)'::regprocedure);
 d:=replace(d,'UPDATE products SET storage_requirement=_requirement WHERE id=p.id;', 'PERFORM set_config(''afyadawa.storage_product'',p.id::text,true); UPDATE products SET storage_requirement=_requirement WHERE id=p.id; PERFORM set_config(''afyadawa.storage_product'','''',true);');
 EXECUTE d;
END $$;
CREATE FUNCTION afyadawa_private.flag_warehouse_quality_change() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$ BEGIN
 IF NEW.quality_status IS DISTINCT FROM OLD.quality_status OR NEW.expiry_date IS DISTINCT FROM OLD.expiry_date THEN UPDATE afyadawa_private.batch_locations SET needs_verification=true,updated_at=now() WHERE batch_id=NEW.id; END IF;RETURN NEW;END $$;
REVOKE ALL ON FUNCTION afyadawa_private.flag_warehouse_quality_change() FROM PUBLIC;
CREATE TRIGGER flag_warehouse_quality_change AFTER UPDATE OF quality_status,expiry_date ON inventory_batches FOR EACH ROW EXECUTE FUNCTION afyadawa_private.flag_warehouse_quality_change();
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='set_product_storage_requirement' THEN f||jsonb_build_object('definition',pg_get_functiondef('public.set_product_storage_requirement(uuid,text)'::regprocedure)) ELSE f END) FROM jsonb_array_elements(document->'functions')f)) WHERE singleton;
