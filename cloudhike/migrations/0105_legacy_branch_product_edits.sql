-- Existing branch-specific legacy identities must remain editable without allowing
-- new identities, tenant moves, SKU changes or changes to server-owned merge links.
DO $$ DECLARE definition text;needle text;BEGIN
 definition:=pg_get_functiondef('afyadawa_private.guard_product_identity()'::regprocedure);
 needle:=' PERFORM set_config(''afyadawa.rpc_definer'',''on'',true);';
 IF strpos(definition,needle)=0 THEN RAISE EXCEPTION 'Review product identity guard before adding legacy edit compatibility';END IF;
 EXECUTE replace(definition,needle,$guard$
 IF TG_OP='UPDATE' AND
  ROW(NEW.id,NEW.pharmacy_id,NEW.name,NEW.strength,NEW.unit_of_measurement,NEW.dosage_form,NEW.packaging,NEW.brand_name,NEW.generic_name,NEW.sku)
  IS NOT DISTINCT FROM
  ROW(OLD.id,OLD.pharmacy_id,OLD.name,OLD.strength,OLD.unit_of_measurement,OLD.dosage_form,OLD.packaging,OLD.brand_name,OLD.generic_name,OLD.sku)
 THEN RETURN NEW;END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);$guard$);
END $$;
