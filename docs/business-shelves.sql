CREATE OR REPLACE FUNCTION public.save_business_shelf(_pharmacy uuid,_row jsonb,_id uuid DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE current_settings jsonb; shelves jsonb; previous jsonb; shelf jsonb; branch uuid; shelf_id uuid:=coalesce(_id,gen_random_uuid()); active boolean;
BEGIN
 PERFORM require_business_permission(_pharmacy,NULL,'settings.manage',true);
 IF jsonb_typeof(_row) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'Shelf details are required'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(_row) k(name) WHERE k.name<>ALL(ARRAY['name','code','description','branch_id','is_active'])) THEN RAISE EXCEPTION 'Unsupported shelf field'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(_row) v WHERE v.key<>'is_active' AND jsonb_typeof(v.value) IS DISTINCT FROM 'string') THEN RAISE EXCEPTION 'Shelf fields must be text'; END IF;
 IF length(btrim(coalesce(_row->>'name',''))) NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'Shelf name must be 1 to 100 characters'; END IF;
 IF coalesce(_row->>'code','') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$' THEN RAISE EXCEPTION 'Shelf code must be 1 to 40 letters, numbers, hyphens or underscores'; END IF;
 IF length(coalesce(_row->>'description',''))>500 THEN RAISE EXCEPTION 'Shelf description must be no more than 500 characters'; END IF;
 IF _row ? 'is_active' AND jsonb_typeof(_row->'is_active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Shelf active status must be true or false'; END IF;
 branch:=try_uuid(_row->>'branch_id');
 IF branch IS NULL OR NOT EXISTS(SELECT 1 FROM branches WHERE id=branch AND pharmacy_id=_pharmacy) OR NOT can_access_branch(_pharmacy,branch) THEN RAISE EXCEPTION 'Select an accessible branch in this business'; END IF;
 SELECT coalesce(settings,'{}'::jsonb) INTO current_settings FROM pharmacies WHERE id=_pharmacy FOR UPDATE;
 shelves:=coalesce(current_settings->'shelves','[]'::jsonb);
 IF jsonb_typeof(shelves)<>'array' THEN RAISE EXCEPTION 'Stored shelf data requires review'; END IF;
 SELECT value INTO previous FROM jsonb_array_elements(shelves) WHERE value->>'id'=shelf_id::text;
 IF _id IS NOT NULL AND previous IS NULL THEN RAISE EXCEPTION 'Shelf not found in this business'; END IF;
 active:=coalesce((_row->>'is_active')::boolean,(previous->>'is_active')::boolean,true);
 IF active AND NOT EXISTS(SELECT 1 FROM branches WHERE id=branch AND is_active) THEN RAISE EXCEPTION 'Active shelves require an active branch'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(shelves) s WHERE s->>'branch_id'=branch::text AND lower(s->>'code')=lower(_row->>'code') AND s->>'id'<>shelf_id::text) THEN RAISE EXCEPTION 'Shelf code already exists in this branch'; END IF;
 shelf:=jsonb_build_object('id',shelf_id,'name',btrim(_row->>'name'),'code',upper(_row->>'code'),'description',btrim(coalesce(_row->>'description','')),'branch_id',branch,'is_active',active,'created_at',coalesce(previous->>'created_at',now()::text),'updated_at',now());
 IF _id IS NULL THEN shelves:=shelves||jsonb_build_array(shelf);
 ELSE SELECT coalesce(jsonb_agg(CASE WHEN value->>'id'=shelf_id::text THEN shelf ELSE value END ORDER BY n),'[]'::jsonb) INTO shelves FROM jsonb_array_elements(shelves) WITH ORDINALITY v(value,n); END IF;
 UPDATE pharmacies SET settings=jsonb_set(current_settings,'{shelves}',shelves),updated_at=now() WHERE id=_pharmacy;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),CASE WHEN _id IS NULL THEN 'created' WHEN NOT active THEN 'archived' ELSE 'updated' END,'shelves',shelf_id::text,jsonb_build_object('previous',previous,'next',shelf));
 RETURN shelf_id;
END $$;
REVOKE ALL ON FUNCTION public.save_business_shelf(uuid,jsonb,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.save_business_shelf(uuid,jsonb,uuid) TO authenticated;
