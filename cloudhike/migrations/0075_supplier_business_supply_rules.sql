-- Supplier orders supply registered businesses, rather than dispense medicine
-- to a patient. Institutional stock purchases do not need a patient-prescription
-- checkbox. Individual sales of restricted products stay in the dispensing flow.
DO $$ DECLARE d text;needle text;BEGIN
 SELECT pg_get_functiondef('public.create_supplier_sale(uuid,uuid,jsonb,uuid)'::regprocedure) INTO d;
 needle:='IF p.is_prescription_required AND NOT rx THEN RAISE EXCEPTION ''Verify the prescription requirements before selling %'',p.name; END IF;';
 IF strpos(d,needle)=0 THEN RAISE EXCEPTION 'Review supplier business supply validation before migration'; END IF;
 d:=replace(d,needle,'IF p.is_prescription_required AND c.connected_pharmacy_id IS NULL AND c.business_kind NOT IN (''pharmacy'',''hospital'',''clinic'',''dispensary'') THEN RAISE EXCEPTION ''% must use the authorized dispensing workflow for an individual customer; supplier business orders are for institutional stock purchases'',p.name; END IF;');
 d:=replace(d,'rx boolean;','');
 d:=replace(d,'rx:=coalesce((_payload->>''rx_checked'')::boolean,false);','');
 EXECUTE d;
END $$;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(SELECT jsonb_agg(CASE WHEN f->>'name'='create_supplier_sale' THEN jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.create_supplier_sale(uuid,uuid,jsonb,uuid)'::regprocedure))) ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
