CREATE FUNCTION public.guard_operational_settings_write() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NEW.settings->'operations' IS DISTINCT FROM OLD.settings->'operations' AND coalesce(current_setting('app.operations_write',true),'')<>'on' THEN RAISE EXCEPTION 'Use the authorized operational settings API'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER operational_settings_write BEFORE UPDATE OF settings ON pharmacies FOR EACH ROW EXECUTE FUNCTION guard_operational_settings_write();

-- Guard direct API writes as well as UI controls. The wrapper retains the validated API.
ALTER FUNCTION public.save_operational_settings(uuid,jsonb,integer) SET SCHEMA afyadawa_private;
REVOKE ALL ON FUNCTION afyadawa_private.save_operational_settings(uuid,jsonb,integer) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.save_operational_settings(_pharmacy uuid,_configuration jsonb,_revision integer) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 IF length(_configuration::text)>100000 THEN RAISE EXCEPTION 'Configuration too large'; END IF;
 PERFORM set_config('app.operations_write','on',true);
 PERFORM afyadawa_private.save_operational_settings(_pharmacy,_configuration,_revision);
 PERFORM set_config('app.operations_write','off',true);
END $$;

CREATE OR REPLACE FUNCTION public.link_sale_to_shift() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; policy jsonb; zone text;
BEGIN
 policy:=afyadawa_private.operation_policy(NEW.pharmacy_id,NEW.cashier_id,NEW.branch_id);
 SELECT * INTO s FROM employee_shifts WHERE user_id=NEW.cashier_id AND pharmacy_id=NEW.pharmacy_id AND ended_at IS NULL AND branch_id IS NOT DISTINCT FROM NEW.branch_id FOR UPDATE;
 IF s.id IS NULL AND coalesce((policy->>'require_active')::boolean,true) THEN RAISE EXCEPTION 'Start your assigned shift before selling'; END IF;
 IF s.id IS NOT NULL THEN
  IF s.status='on_break' THEN RAISE EXCEPTION 'Resume your shift before selling'; END IF;
  zone:=coalesce((SELECT settings->'operations'->'branch_timezones'->>NEW.branch_id::text FROM pharmacies WHERE id=NEW.pharmacy_id),(SELECT settings->'shifts'->>'timezone' FROM pharmacies WHERE id=NEW.pharmacy_id),'Africa/Dar_es_Salaam');
  IF NOT coalesce((policy->>'allow_overnight')::boolean,true) AND (s.started_at AT TIME ZONE zone)::date<>(clock_timestamp() AT TIME ZONE zone)::date THEN RAISE EXCEPTION 'End the previous-day shift before selling'; END IF;
  IF clock_timestamp()>s.started_at+make_interval(hours=>coalesce((policy->>'maximum_hours')::int,24),mins=>s.extended_minutes) THEN RAISE EXCEPTION 'Maximum shift duration reached; end the shift or request an approved extension'; END IF;
 END IF;
 IF NEW.shift_id IS NULL THEN NEW.shift_id:=s.id; END IF;
 IF NEW.shift_id IS NOT NULL AND NEW.shift_id IS DISTINCT FROM s.id THEN RAISE EXCEPTION 'Active assigned shift required'; END IF;
 RETURN NEW;
END $$;

ALTER FUNCTION public.start_shift(uuid,uuid,integer,numeric,text) SET SCHEMA afyadawa_private;
REVOKE ALL ON FUNCTION afyadawa_private.start_shift(uuid,uuid,integer,numeric,text) FROM PUBLIC,anon,authenticated;
CREATE FUNCTION public.start_shift(_pharmacy uuid,_branch uuid,_minutes integer,_opening_cash numeric,_drawer text) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE policy jsonb;
BEGIN
 PERFORM require_business_permission(_pharmacy,_branch,'shifts.view',true);
 policy:=afyadawa_private.operation_policy(_pharmacy,auth.uid(),_branch);
 IF coalesce((policy->>'require_opening_cash')::boolean,true) AND _opening_cash IS NULL THEN RAISE EXCEPTION 'Count and declare opening cash'; END IF;
 RETURN afyadawa_private.start_shift(_pharmacy,_branch,_minutes,coalesce(_opening_cash,0),_drawer);
END $$;

ALTER TABLE public.products ADD COLUMN report_classification text NOT NULL DEFAULT 'unknown' CHECK(report_classification IN ('unknown','medicine','other')),
 ADD COLUMN report_unit_multiplier numeric(14,6) CHECK(report_unit_multiplier>0), ADD COLUMN report_base_unit text CHECK(length(report_base_unit) BETWEEN 1 AND 40);
ALTER TABLE public.sales ADD COLUMN report_channel text CHECK(report_channel IN ('pos','online','wholesale','delivery','unclassified')),
 ADD COLUMN report_branch_name text, ADD COLUMN report_employee_name text;
ALTER TABLE public.sale_items ADD COLUMN report_unit_cost numeric, ADD COLUMN report_classification text,
 ADD COLUMN report_unit_multiplier numeric, ADD COLUMN report_base_unit text, ADD COLUMN report_product_name text,
 ADD COLUMN report_category_id uuid, ADD COLUMN report_category_name text, ADD COLUMN report_group_name text;

CREATE FUNCTION public.snapshot_sale_reporting() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
BEGIN
 NEW.report_channel:='pos';
 SELECT name INTO NEW.report_branch_name FROM branches WHERE id=NEW.branch_id AND pharmacy_id=NEW.pharmacy_id;
 SELECT full_name INTO NEW.report_employee_name FROM profiles WHERE id=NEW.cashier_id;
 RETURN NEW;
END $$;
CREATE TRIGGER reporting_sale_snapshot BEFORE INSERT ON sales FOR EACH ROW EXECUTE FUNCTION snapshot_sale_reporting();

CREATE FUNCTION public.snapshot_sale_item_reporting() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p products;
BEGIN
 SELECT * INTO p FROM products WHERE id=NEW.product_id;
 NEW.report_product_name:=p.name;NEW.report_classification:=p.report_classification;NEW.report_unit_multiplier:=p.report_unit_multiplier;NEW.report_base_unit:=p.report_base_unit;
 NEW.report_category_id:=p.category_id;SELECT name INTO NEW.report_category_name FROM categories WHERE id=p.category_id;
 NEW.report_group_name:=coalesce(nullif(p.dosage_form,''),'Unclassified');
 SELECT cost_per_unit INTO NEW.report_unit_cost FROM inventory_batches WHERE id=NEW.batch_id AND product_id=NEW.product_id;
 RETURN NEW;
END $$;
CREATE TRIGGER reporting_sale_item_snapshot BEFORE INSERT ON sale_items FOR EACH ROW EXECUTE FUNCTION snapshot_sale_item_reporting();

CREATE FUNCTION public.set_product_reporting_attributes(_product uuid,_classification text,_multiplier numeric,_unit text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE p products;
BEGIN
 SELECT * INTO p FROM products WHERE id=_product FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Product not found'; END IF;
 PERFORM require_business_permission(p.pharmacy_id,NULL,'products.edit',true);
 UPDATE products SET report_classification=_classification,report_unit_multiplier=_multiplier,report_base_unit=nullif(trim(_unit),''),updated_at=now() WHERE id=_product;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(p.pharmacy_id,auth.uid(),'product_reporting_attributes_updated','products',p.id::text,jsonb_build_object('classification',_classification,'multiplier',_multiplier,'base_unit',_unit,'historical_rows_changed',false));
END $$;

REVOKE ALL ON FUNCTION public.save_operational_settings(uuid,jsonb,integer),public.start_shift(uuid,uuid,integer,numeric,text),public.set_product_reporting_attributes(uuid,text,numeric,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_operational_settings(uuid,jsonb,integer),public.start_shift(uuid,uuid,integer,numeric,text),public.set_product_reporting_attributes(uuid,text,numeric,text) TO authenticated;
NOTIFY pgrst,'reload schema';
