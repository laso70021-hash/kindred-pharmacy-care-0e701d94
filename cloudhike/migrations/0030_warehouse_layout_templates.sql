DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
-- A template creates empty locations only. It never creates products or stock.
CREATE FUNCTION public.apply_warehouse_layout_template(_pharmacy uuid,_branch uuid,_options jsonb,_key uuid,_confirmed boolean) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');preset text:=_options->>'preset';code text:=upper(trim(_options->>'floor_code'));title text:=trim(_options->>'floor_name');capacity integer:=(_options->>'capacity_per_bin')::integer;floor_id uuid;rack_id uuid;zone_id uuid;result_id uuid;previous jsonb;racks integer;bins integer;ri integer;bi integer;rx numeric;rw numeric;bin_y numeric;bh numeric;storage text;normalized jsonb;
BEGIN
 IF _key IS NULL OR _confirmed IS DISTINCT FROM true THEN RAISE EXCEPTION 'Review and confirm the layout before applying this template'; END IF;
 IF _branch IS NULL OR NOT can_access_branch(_pharmacy,_branch) OR NOT(has_business_permission(_pharmacy,_branch,'settings.manage',true) OR has_business_permission(_pharmacy,_branch,'inventory.adjust',true)) THEN RAISE EXCEPTION 'Location templates require settings.manage or inventory.adjust in the assigned branch' USING ERRCODE='42501'; END IF;
 IF preset IS NULL OR preset NOT IN ('stockroom','warehouse','cold-room') OR code IS NULL OR code !~ '^[A-Z0-9][A-Z0-9-]{0,11}$' OR title IS NULL OR length(title) NOT BETWEEN 1 AND 100 OR capacity IS NULL OR capacity NOT BETWEEN 1 AND 1000000 THEN RAISE EXCEPTION 'Choose a template, floor code/name and a verified whole-unit capacity from 1 to 1000000'; END IF;
 normalized:=jsonb_build_object('preset',preset,'floor_code',code,'floor_name',title,'capacity_per_bin',capacity);
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM pg_advisory_xact_lock(hashtextextended('warehouse:'||_branch::text,0));
 SELECT details INTO previous FROM audit_logs WHERE pharmacy_id=_pharmacy AND user_id=auth.uid() AND entity='warehouse_template' AND entity_id=_key::text LIMIT 1;
 IF previous IS NOT NULL THEN
  IF previous->'options' IS DISTINCT FROM normalized OR previous->>'branch_id' IS DISTINCT FROM _branch::text THEN RAISE EXCEPTION 'Template request key already has different details'; END IF;
  result_id:=(previous->>'floor_id')::uuid;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result_id;
 END IF;
 IF EXISTS(SELECT 1 FROM afyadawa_private.warehouse_locations l WHERE l.pharmacy_id=_pharmacy AND l.branch_id=_branch AND l.code=apply_warehouse_layout_template.code) THEN RAISE EXCEPTION 'This floor code already exists. Choose another code; existing locations are preserved'; END IF;
 floor_id:=save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','floor','code',code,'name',title,'x',0,'y',0,'width',1000,'height',650,'capacity',0,'storage_class','ambient'));
 -- Operational areas follow the reference layout; all quantities remain zero.
 PERFORM save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','zone','parent_id',floor_id,'code',code||'-RECV','name','Receiving & Inspection','x',20,'y',20,'width',170,'height',220,'capacity',0,'storage_class','ambient'));
 PERFORM save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','zone','parent_id',floor_id,'code',code||'-STAGE','name','Staging Area','x',20,'y',260,'width',170,'height',240,'capacity',0,'storage_class','ambient'));
 PERFORM save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','zone','parent_id',floor_id,'code',code||'-PACK','name','Packing Area','x',810,'y',420,'width',170,'height',80,'capacity',0,'storage_class','ambient'));
 PERFORM save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','zone','parent_id',floor_id,'code',code||'-LOAD','name','Dispatch & Loading','x',20,'y',550,'width',960,'height',80,'capacity',0,'storage_class','ambient'));
 zone_id:=save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','zone','parent_id',floor_id,'code',code||'-QA','name','Quarantine','x',810,'y',260,'width',170,'height',140,'capacity',0,'storage_class','quarantine'));
 PERFORM save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','bin','parent_id',zone_id,'code',code||'-Q01-B01','name','Quarantine bin','x',820,'y',300,'width',150,'height',85,'capacity',capacity,'storage_class','quarantine'));
 racks:=CASE preset WHEN 'warehouse' THEN 4 WHEN 'stockroom' THEN 2 ELSE 2 END;
 bins:=CASE preset WHEN 'warehouse' THEN 6 ELSE 4 END;
 storage:=CASE WHEN preset='cold-room' THEN 'refrigerated' ELSE 'ambient' END;
 IF preset='cold-room' THEN
  PERFORM save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','zone','parent_id',floor_id,'code',code||'-COLD','name','Cold Storage (2–8°C)','x',810,'y',20,'width',170,'height',220,'capacity',0,'storage_class','refrigerated'));
 END IF;
 FOR ri IN 1..racks LOOP
  rx:=220+(ri-1)*(560.0/racks);rw:=560.0/racks-25;
  rack_id:=save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','rack','parent_id',floor_id,'code',code||'-R'||lpad(ri::text,2,'0'),'name','Rack '||lpad(ri::text,2,'0'),'x',rx,'y',40,'width',rw,'height',460,'capacity',0,'storage_class',storage));
  FOR bi IN 1..bins LOOP
   bh:=410.0/bins-8;bin_y:=80+(bi-1)*(410.0/bins);
   PERFORM save_warehouse_location(_pharmacy,_branch,jsonb_build_object('kind','bin','parent_id',rack_id,'code',code||'-R'||lpad(ri::text,2,'0')||'-B'||lpad(bi::text,2,'0'),'name','Rack '||ri||' · Bin '||bi,'x',rx+8,'y',bin_y,'width',rw-16,'height',bh,'capacity',capacity,'storage_class',storage));
  END LOOP;
 END LOOP;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'warehouse_template_applied','warehouse_template',_key::text,jsonb_build_object('branch_id',_branch,'floor_id',floor_id,'options',normalized,'created_stock',false));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN floor_id;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;END $$;
REVOKE ALL ON FUNCTION public.apply_warehouse_layout_template(uuid,uuid,jsonb,uuid,boolean) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',document->'functions'||(SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname='apply_warehouse_layout_template')) WHERE singleton;

