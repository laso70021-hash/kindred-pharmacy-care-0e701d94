-- Leads and interactions are new lifecycles. Customers, supplier organizations,
-- memberships, quotations and orders remain their existing authoritative records.
DO $$ BEGIN IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment IN ('local','development')) THEN RAISE EXCEPTION 'Verified development target required'; END IF; END $$;
CREATE TABLE IF NOT EXISTS afyadawa_private.supplier_leads(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),pharmacy_id uuid NOT NULL REFERENCES pharmacies(id),branch_id uuid NOT NULL REFERENCES branches(id),
 customer_id uuid REFERENCES customers(id),customer_pharmacy_id uuid REFERENCES pharmacies(id),quotation_order_id uuid REFERENCES wholesale_orders(id),
 company_name text NOT NULL CHECK(length(trim(company_name)) BETWEEN 2 AND 200),contact_name text NOT NULL DEFAULT '',phone text NOT NULL DEFAULT '',email text NOT NULL DEFAULT '',location text NOT NULL DEFAULT '',source text NOT NULL DEFAULT '',
 interested_products uuid[] NOT NULL DEFAULT '{}',estimated_value numeric(16,2) NOT NULL DEFAULT 0 CHECK(estimated_value>=0),
 assigned_to uuid NOT NULL REFERENCES auth.users(id),stage text NOT NULL DEFAULT 'new' CHECK(stage IN ('new','contacted','quotation_sent','negotiation','won','lost')),
 last_contact_at timestamptz,next_follow_up timestamptz,notes text NOT NULL DEFAULT '',created_by uuid NOT NULL REFERENCES auth.users(id),request_key uuid NOT NULL,
 revision integer NOT NULL DEFAULT 1,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now(),UNIQUE(pharmacy_id,created_by,request_key));
CREATE INDEX IF NOT EXISTS supplier_leads_scope ON afyadawa_private.supplier_leads(pharmacy_id,branch_id,assigned_to,updated_at DESC);
CREATE INDEX IF NOT EXISTS supplier_leads_followup ON afyadawa_private.supplier_leads(pharmacy_id,next_follow_up) WHERE stage NOT IN ('won','lost');
CREATE TABLE IF NOT EXISTS afyadawa_private.supplier_crm_activities(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),lead_id uuid NOT NULL REFERENCES afyadawa_private.supplier_leads(id),actor_id uuid NOT NULL REFERENCES auth.users(id),
 kind text NOT NULL CHECK(kind IN ('note','call','meeting','task')),body text NOT NULL CHECK(length(trim(body)) BETWEEN 1 AND 4000),due_at timestamptz,completed_at timestamptz,
 request_key uuid NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(lead_id,actor_id,request_key));
CREATE INDEX IF NOT EXISTS supplier_crm_activity_lead ON afyadawa_private.supplier_crm_activities(lead_id,created_at DESC);
ALTER TABLE afyadawa_private.supplier_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.supplier_leads FORCE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.supplier_crm_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE afyadawa_private.supplier_crm_activities FORCE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS server_only ON afyadawa_private.supplier_leads;
CREATE POLICY server_only ON afyadawa_private.supplier_leads FOR ALL USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
DROP POLICY IF EXISTS server_only ON afyadawa_private.supplier_crm_activities;
CREATE POLICY server_only ON afyadawa_private.supplier_crm_activities FOR ALL USING(current_setting('afyadawa.rpc_definer',true)='on') WITH CHECK(current_setting('afyadawa.rpc_definer',true)='on');
REVOKE ALL ON afyadawa_private.supplier_leads,afyadawa_private.supplier_crm_activities FROM PUBLIC;

CREATE OR REPLACE FUNCTION public.supplier_crm_entitled(_pharmacy uuid) RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer boolean;
BEGIN
 IF auth.uid() IS NULL OR NOT user_belongs_to_pharmacy(_pharmacy) THEN RETURN false; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT EXISTS(SELECT 1 FROM pharmacies p JOIN subscription_plans s ON s.id=p.plan_id WHERE p.id=_pharmacy AND p.business_type='supplier' AND pharmacy_is_current(p.id)
 AND (s.slug='network' OR s.features @> '["supplier_crm"]'::jsonb OR s.features->'supplier_crm'='true'::jsonb)
 AND (p.status::text='active' OR (p.status::text='trial' AND (s.features @> '["supplier_crm_trial"]'::jsonb OR s.features->'supplier_crm_trial'='true'::jsonb)))) INTO answer;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
CREATE OR REPLACE FUNCTION afyadawa_private.require_supplier_crm(_pharmacy uuid,_branch uuid,_write boolean) RETURNS void LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
 IF NOT supplier_crm_entitled(_pharmacy) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='CRM requires an active Pharmacy Network supplier entitlement. Historical records are retained.'; END IF;
 PERFORM require_business_permission(_pharmacy,_branch,CASE WHEN _write THEN 'crm.manage' ELSE 'crm.view' END,_write);
END $$;

CREATE OR REPLACE FUNCTION public.supplier_crm_list(_pharmacy uuid,_branch uuid DEFAULT NULL,_search text DEFAULT '',_offset integer DEFAULT 0) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); result jsonb;
BEGIN
 PERFORM afyadawa_private.require_supplier_crm(_pharmacy,_branch,false);
 IF length(_search)>200 OR _offset<0 THEN RAISE EXCEPTION 'Invalid search or page'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 WITH visible AS (SELECT l.* FROM afyadawa_private.supplier_leads l WHERE l.pharmacy_id=_pharmacy AND (_branch IS NULL OR l.branch_id=_branch)
 AND can_access_branch(l.pharmacy_id,l.branch_id) AND (l.assigned_to=auth.uid() OR has_business_permission(l.pharmacy_id,l.branch_id,'crm.organization',false))
 AND (l.company_name ILIKE '%'||_search||'%' OR l.contact_name ILIKE '%'||_search||'%' OR l.phone ILIKE '%'||_search||'%'))
 SELECT jsonb_build_object('summary',(SELECT jsonb_build_object('total',count(*),'new',count(*) FILTER(WHERE stage='new'),'qualified',count(*) FILTER(WHERE stage IN ('quotation_sent','negotiation')),'won',count(*) FILTER(WHERE stage='won'),'followups_due',count(*) FILTER(WHERE stage NOT IN ('won','lost') AND next_follow_up<=now())) FROM visible),
 'leads',(SELECT coalesce(jsonb_agg(to_jsonb(r) ORDER BY r.updated_at DESC,r.id),'[]') FROM (SELECT v.*,p.full_name assigned_name FROM visible v LEFT JOIN profiles p ON p.id=v.assigned_to ORDER BY v.updated_at DESC,v.id LIMIT 50 OFFSET _offset)r)) INTO result;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.save_supplier_crm_lead(_pharmacy uuid,_branch uuid,_id uuid,_revision integer,_payload jsonb,_key uuid) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); l afyadawa_private.supplier_leads; next_l afyadawa_private.supplier_leads; assignee uuid; customer uuid; company uuid; quotation uuid; products uuid[]; result uuid;
BEGIN
 PERFORM afyadawa_private.require_supplier_crm(_pharmacy,_branch,true);
 IF _branch IS NULL OR _key IS NULL OR jsonb_typeof(_payload)<>'object' OR pg_column_size(_payload)>16000 OR EXISTS(SELECT 1 FROM jsonb_object_keys(_payload) k WHERE k NOT IN ('company_name','contact_name','phone','email','location','source','interested_products','estimated_value','assigned_to','stage','next_follow_up','notes','customer_id','customer_pharmacy_id','quotation_order_id')) THEN RAISE EXCEPTION 'Invalid CRM fields'; END IF;
 IF length(trim(coalesce(_payload->>'company_name',''))) NOT BETWEEN 2 AND 200 OR length(coalesce(_payload->>'notes',''))>4000 OR length(coalesce(_payload->>'contact_name',''))>200 OR length(coalesce(_payload->>'phone',''))>80 OR length(coalesce(_payload->>'email',''))>255 OR length(coalesce(_payload->>'location',''))>400 OR length(coalesce(_payload->>'source',''))>200 THEN RAISE EXCEPTION 'Check required company name and field lengths'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 PERFORM pg_advisory_xact_lock(hashtextextended(_pharmacy::text||auth.uid()::text||_key::text,0));
 IF _id IS NULL THEN SELECT * INTO l FROM afyadawa_private.supplier_leads WHERE pharmacy_id=_pharmacy AND created_by=auth.uid() AND request_key=_key; IF l.id IS NOT NULL THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN l.id; END IF;
 ELSE SELECT * INTO l FROM afyadawa_private.supplier_leads WHERE id=_id AND pharmacy_id=_pharmacy AND branch_id=_branch FOR UPDATE;
  IF l.id IS NULL OR NOT (l.assigned_to=auth.uid() OR has_business_permission(_pharmacy,_branch,'crm.organization',false)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Lead unavailable in your assigned CRM scope'; END IF;
  IF l.revision<>_revision THEN RAISE EXCEPTION 'This lead changed. Reload before saving'; END IF;
 END IF;
 assignee:=coalesce(nullif(_payload->>'assigned_to','')::uuid,l.assigned_to,auth.uid());
 IF assignee<>coalesce(l.assigned_to,auth.uid()) THEN PERFORM require_business_permission(_pharmacy,_branch,'crm.assign',true); END IF;
 IF NOT EXISTS(SELECT 1 FROM pharmacies p WHERE p.id=_pharmacy AND p.owner_id=assignee) AND NOT EXISTS(SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id WHERE m.pharmacy_id=_pharmacy AND m.user_id=assignee AND m.is_active AND m.employment_status='active' AND 'crm.manage'=ANY(r.permissions) AND CASE WHEN cardinality(m.branch_ids)>0 THEN _branch=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END) THEN RAISE EXCEPTION 'Assign this lead to an active CRM employee in the selected warehouse'; END IF;
 customer:=nullif(_payload->>'customer_id','')::uuid;company:=nullif(_payload->>'customer_pharmacy_id','')::uuid;quotation:=nullif(_payload->>'quotation_order_id','')::uuid;
 IF customer IS NOT NULL AND NOT EXISTS(SELECT 1 FROM customers c WHERE c.id=customer AND c.pharmacy_id=_pharmacy) THEN RAISE EXCEPTION 'Customer does not belong to this supplier'; END IF;
 IF company IS NOT NULL AND NOT EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.supplier_id=_pharmacy AND o.buyer_pharmacy_id=company) THEN RAISE EXCEPTION 'Select an existing pharmacy customer relationship'; END IF;
 IF quotation IS NOT NULL AND NOT EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.id=quotation AND o.supplier_id=_pharmacy AND o.buyer_pharmacy_id=company AND o.status IN ('quoted','payment_submitted','confirmed','preparing','dispatched','in_transit','delivered','completed')) THEN RAISE EXCEPTION 'Quotation must belong to this supplier and linked pharmacy customer'; END IF;
 SELECT coalesce(array_agg(value::uuid),'{}') INTO products FROM jsonb_array_elements_text(coalesce(_payload->'interested_products','[]'));
 IF cardinality(products)>100 OR EXISTS(SELECT 1 FROM unnest(products) p WHERE NOT EXISTS(SELECT 1 FROM public.products x WHERE x.id=p AND x.pharmacy_id=_pharmacy AND x.is_active)) THEN RAISE EXCEPTION 'Interested products must come from this supplier catalogue'; END IF;
 IF _id IS NULL THEN INSERT INTO afyadawa_private.supplier_leads(pharmacy_id,branch_id,company_name,assigned_to,created_by,request_key) VALUES(_pharmacy,_branch,trim(_payload->>'company_name'),assignee,auth.uid(),_key) RETURNING * INTO l; END IF;
 UPDATE afyadawa_private.supplier_leads SET company_name=trim(_payload->>'company_name'),contact_name=coalesce(_payload->>'contact_name',''),phone=coalesce(_payload->>'phone',''),email=coalesce(_payload->>'email',''),location=coalesce(_payload->>'location',''),source=coalesce(_payload->>'source',''),interested_products=products,estimated_value=coalesce(nullif(_payload->>'estimated_value','')::numeric,0),assigned_to=assignee,stage=coalesce(_payload->>'stage','new'),next_follow_up=nullif(_payload->>'next_follow_up','')::timestamptz,notes=coalesce(_payload->>'notes',''),customer_id=customer,customer_pharmacy_id=company,quotation_order_id=quotation,revision=revision+1,updated_at=now() WHERE id=l.id RETURNING * INTO next_l;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),CASE WHEN _id IS NULL THEN 'crm_lead_created' ELSE 'crm_lead_updated' END,'supplier_lead',l.id::text,jsonb_build_object('branch_id',_branch,'before',CASE WHEN _id IS NULL THEN NULL ELSE to_jsonb(l) END,'after',to_jsonb(next_l)));
 IF assignee<>auth.uid() AND (_id IS NULL OR assignee<>l.assigned_to) THEN INSERT INTO notifications(user_id,pharmacy_id,kind,title,body,link) VALUES(assignee,_pharmacy,'crm','Customer follow-up assigned',next_l.company_name,'/pharmacy?id='||_pharmacy||'#crm'); END IF;
 result:=l.id;PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.supplier_crm_activity(_lead uuid,_kind text,_body text,_due timestamptz,_key uuid,_complete uuid DEFAULT NULL) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); l afyadawa_private.supplier_leads; result uuid;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to update CRM'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT * INTO l FROM afyadawa_private.supplier_leads WHERE id=_lead FOR UPDATE;
 IF l.id IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Lead unavailable'; END IF;
 PERFORM afyadawa_private.require_supplier_crm(l.pharmacy_id,l.branch_id,true);
 IF NOT (l.assigned_to=auth.uid() OR has_business_permission(l.pharmacy_id,l.branch_id,'crm.organization',false)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Only assigned CRM employees can update this lead'; END IF;
 IF _complete IS NOT NULL THEN
  UPDATE afyadawa_private.supplier_crm_activities SET completed_at=coalesce(completed_at,now()) WHERE id=_complete AND lead_id=l.id AND kind='task' RETURNING id INTO result;
  IF result IS NULL THEN RAISE EXCEPTION 'Task unavailable on this lead'; END IF;
 ELSE
  IF _kind NOT IN ('note','call','meeting','task') OR length(trim(coalesce(_body,''))) NOT BETWEEN 1 AND 4000 OR _key IS NULL OR (_kind='task' AND _due IS NULL) THEN RAISE EXCEPTION 'Give an activity description and task due date'; END IF;
  INSERT INTO afyadawa_private.supplier_crm_activities(lead_id,actor_id,kind,body,due_at,request_key) VALUES(l.id,auth.uid(),_kind,trim(_body),_due,_key) ON CONFLICT(lead_id,actor_id,request_key) DO NOTHING RETURNING id INTO result;
  IF result IS NULL THEN SELECT id INTO result FROM afyadawa_private.supplier_crm_activities WHERE lead_id=l.id AND actor_id=auth.uid() AND request_key=_key; PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result; END IF;
  IF _kind IN ('call','meeting') THEN UPDATE afyadawa_private.supplier_leads SET last_contact_at=now(),updated_at=now(),revision=revision+1 WHERE id=l.id; END IF;
  IF _kind='task' THEN UPDATE afyadawa_private.supplier_leads SET next_follow_up=least(coalesce(next_follow_up,_due),_due),updated_at=now(),revision=revision+1 WHERE id=l.id; END IF;
 END IF;
 IF _complete IS NOT NULL THEN UPDATE afyadawa_private.supplier_leads SET next_follow_up=(SELECT min(due_at) FROM afyadawa_private.supplier_crm_activities WHERE lead_id=l.id AND kind='task' AND completed_at IS NULL),updated_at=now(),revision=revision+1 WHERE id=l.id; END IF;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(l.pharmacy_id,auth.uid(),CASE WHEN _complete IS NULL THEN 'crm_activity_recorded' ELSE 'crm_task_completed' END,'supplier_crm_activity',result::text,jsonb_build_object('lead_id',l.id,'branch_id',l.branch_id));
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.supplier_crm_detail(_lead uuid) RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');l afyadawa_private.supplier_leads;result jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to view CRM'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);SELECT * INTO l FROM afyadawa_private.supplier_leads WHERE id=_lead;
 IF l.id IS NULL THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Lead unavailable'; END IF;
 PERFORM afyadawa_private.require_supplier_crm(l.pharmacy_id,l.branch_id,false);
 IF NOT(l.assigned_to=auth.uid() OR has_business_permission(l.pharmacy_id,l.branch_id,'crm.organization',false)) THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Lead unavailable in your CRM assignment'; END IF;
 SELECT jsonb_build_object('lead',to_jsonb(l),'activities',(SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.created_at DESC),'[]') FROM (SELECT * FROM afyadawa_private.supplier_crm_activities WHERE lead_id=l.id ORDER BY created_at DESC LIMIT 100)a),
 'orders',(SELECT coalesce(jsonb_agg(to_jsonb(o) ORDER BY o.created_at DESC),'[]') FROM (SELECT id,order_number,status,created_at,CASE WHEN has_business_permission(l.pharmacy_id,l.branch_id,'reports.finance',false) AND has_business_permission(l.pharmacy_id,l.branch_id,'prices.selling',false) THEN total_amount ELSE NULL END total FROM wholesale_orders WHERE supplier_id=l.pharmacy_id AND buyer_pharmacy_id=l.customer_pharmacy_id ORDER BY created_at DESC LIMIT 50)o)) INTO result;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;

CREATE OR REPLACE FUNCTION public.supplier_crm_references(_pharmacy uuid,_branch uuid,_search text DEFAULT '') RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off');result jsonb;
BEGIN
 PERFORM afyadawa_private.require_supplier_crm(_pharmacy,_branch,false);
 IF length(_search)>200 THEN RAISE EXCEPTION 'Search too long'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 SELECT jsonb_build_object('customers',(SELECT coalesce(jsonb_agg(to_jsonb(c)),'[]') FROM (SELECT id,full_name name FROM customers WHERE pharmacy_id=_pharmacy AND full_name ILIKE '%'||_search||'%' ORDER BY full_name LIMIT 50)c),
 'pharmacies',(SELECT coalesce(jsonb_agg(to_jsonb(p)),'[]') FROM (SELECT id,name FROM pharmacies p WHERE name ILIKE '%'||_search||'%' AND EXISTS(SELECT 1 FROM wholesale_orders o WHERE o.supplier_id=_pharmacy AND o.buyer_pharmacy_id=p.id) ORDER BY name LIMIT 50)p),
 'products',(SELECT coalesce(jsonb_agg(to_jsonb(p)),'[]') FROM (SELECT id,name FROM products WHERE pharmacy_id=_pharmacy AND is_active AND name ILIKE '%'||_search||'%' ORDER BY name LIMIT 50)p),
 'employees',(SELECT coalesce(jsonb_agg(to_jsonb(p)),'[]') FROM (SELECT p.id,p.full_name name FROM profiles p WHERE has_business_permission(_pharmacy,_branch,'crm.assign',false) AND (EXISTS(SELECT 1 FROM pharmacies x WHERE x.id=_pharmacy AND x.owner_id=p.id) OR EXISTS(SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id WHERE m.pharmacy_id=_pharmacy AND m.user_id=p.id AND m.is_active AND m.employment_status='active' AND 'crm.manage'=ANY(r.permissions) AND CASE WHEN cardinality(m.branch_ids)>0 THEN _branch=ANY(m.branch_ids) WHEN m.branch_id IS NOT NULL THEN _branch=m.branch_id ELSE true END)) ORDER BY p.full_name LIMIT 100)p)) INTO result;
 PERFORM set_config('afyadawa.rpc_definer',prior,true);RETURN result;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true);RAISE;
END $$;
REVOKE ALL ON FUNCTION public.supplier_crm_entitled(uuid),public.supplier_crm_list(uuid,uuid,text,integer),public.save_supplier_crm_lead(uuid,uuid,uuid,integer,jsonb,uuid),public.supplier_crm_activity(uuid,text,text,timestamptz,uuid,uuid),public.supplier_crm_detail(uuid),public.supplier_crm_references(uuid,uuid,text),afyadawa_private.require_supplier_crm(uuid,uuid,boolean) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]') FROM jsonb_array_elements(document->'functions') f WHERE f->>'name' NOT IN ('supplier_crm_entitled','supplier_crm_list','save_supplier_crm_lead','supplier_crm_activity','supplier_crm_detail','supplier_crm_references'))||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.pronamespace='public'::regnamespace AND p.proname IN ('supplier_crm_entitled','supplier_crm_list','save_supplier_crm_lead','supplier_crm_activity','supplier_crm_detail','supplier_crm_references'))) WHERE singleton;

