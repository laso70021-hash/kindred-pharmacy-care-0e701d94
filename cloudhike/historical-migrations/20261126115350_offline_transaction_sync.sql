-- Idempotent replay of the three explicitly supported offline transaction types.
CREATE TABLE public.offline_operations (
 id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES auth.users(id),
 pharmacy_id uuid REFERENCES public.pharmacies(id), branch_id uuid REFERENCES public.branches(id),
 kind text NOT NULL CHECK(kind IN ('sale','receive','expense')),
 request_hash text NOT NULL, captured_at timestamptz NOT NULL, synced_at timestamptz NOT NULL DEFAULT now(), result jsonb NOT NULL
);
CREATE INDEX offline_operations_user_business ON public.offline_operations(user_id,pharmacy_id,synced_at DESC);
ALTER TABLE public.offline_operations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.offline_operations FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.offline_operations TO authenticated;
CREATE POLICY offline_operations_own_read ON public.offline_operations FOR SELECT TO authenticated
 USING(user_id=(SELECT auth.uid()) AND ((pharmacy_id IS NULL AND is_platform_admin()) OR (user_belongs_to_pharmacy(pharmacy_id) AND (branch_id IS NULL OR can_access_branch(pharmacy_id,branch_id)))));

CREATE FUNCTION public.sync_offline_operation(_id uuid,_pharmacy uuid,_branch uuid,_kind text,_payload jsonb,_captured_at timestamptz)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE previous offline_operations%ROWTYPE; fingerprint text; result_id uuid; result_value jsonb; item jsonb; price numeric; target_branch uuid; clean_items jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in before syncing'; END IF;
 IF _id IS NULL OR _kind IS NULL OR _kind NOT IN ('sale','receive','expense') OR _payload IS NULL OR jsonb_typeof(_payload)<>'object' OR octet_length(_payload::text)>100000 THEN RAISE EXCEPTION 'Invalid offline operation'; END IF;
 fingerprint:=encode(sha256(convert_to(jsonb_build_array(_pharmacy,_branch,_kind,_payload,_captured_at)::text,'UTF8')),'hex');
 PERFORM pg_advisory_xact_lock(hashtextextended(_id::text,0));
 SELECT * INTO previous FROM offline_operations WHERE id=_id;
 IF FOUND THEN
  IF previous.user_id<>auth.uid() OR previous.pharmacy_id IS DISTINCT FROM _pharmacy OR previous.request_hash<>fingerprint THEN RAISE EXCEPTION 'Offline operation identity mismatch'; END IF;
  IF (_pharmacy IS NULL AND NOT is_platform_admin()) OR (_pharmacy IS NOT NULL AND NOT user_belongs_to_pharmacy(_pharmacy)) OR (previous.branch_id IS NOT NULL AND NOT can_access_branch(_pharmacy,previous.branch_id)) THEN RAISE EXCEPTION 'Business access changed'; END IF;
  RETURN previous.result;
 END IF;
 IF _captured_at IS NULL OR _captured_at>now()+interval '5 minutes' OR _captured_at<now()-interval '30 days' THEN RAISE EXCEPTION 'Offline capture time requires review (maximum 30 days)'; END IF;
 IF _pharmacy IS NULL AND (_kind<>'expense' OR NOT is_platform_admin()) THEN RAISE EXCEPTION 'A business is required'; END IF;
 IF _branch IS NOT NULL AND NOT EXISTS(SELECT 1 FROM branches WHERE id=_branch AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE) THEN RAISE EXCEPTION 'Branch is no longer available'; END IF;
 IF _kind='sale' THEN
  PERFORM require_business_permission(_pharmacy,_branch,'sales.create',true);
  IF _branch IS NULL OR jsonb_typeof(_payload->'items')<>'array' OR jsonb_array_length(_payload->'items') NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Invalid offline sale'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_array_elements(_payload->'items') x GROUP BY x->>'product_id' HAVING count(*)>1) THEN RAISE EXCEPTION 'Duplicate sale product'; END IF;
  clean_items:='[]'::jsonb;
  FOR item IN SELECT * FROM jsonb_array_elements(_payload->'items') ORDER BY value->>'product_id' LOOP
   SELECT selling_price INTO price FROM products WHERE id=try_uuid(item->>'product_id') AND pharmacy_id=_pharmacy AND is_active IS NOT FALSE FOR UPDATE;
   IF NOT FOUND OR (item->>'unit_price')::numeric IS DISTINCT FROM price THEN RAISE EXCEPTION 'Price or product changed. Review this offline sale before syncing.'; END IF;
   IF (item->>'quantity')::integer IS NULL OR (item->>'quantity')::integer<=0 THEN RAISE EXCEPTION 'Invalid sale quantity'; END IF;
   clean_items:=clean_items||jsonb_build_array(jsonb_build_object('product_id',item->>'product_id','quantity',(item->>'quantity')::integer));
  END LOOP;
  result_id:=create_sale(_pharmacy,_branch,clean_items,_payload->>'method',coalesce((_payload->>'discount')::numeric,0),_payload->>'reference');
 ELSIF _kind='receive' THEN
  SELECT id INTO target_branch FROM branches WHERE pharmacy_id=_pharmacy AND lower(code)=lower(trim(_payload->>'branch_code')) AND is_active IS NOT FALSE;
  IF _branch IS NULL OR target_branch IS DISTINCT FROM _branch THEN RAISE EXCEPTION 'Receiving branch changed. Review this receipt.'; END IF;
  PERFORM require_business_permission(_pharmacy,_branch,'inventory.receive',true);
  result_id:=save_business_entry(_pharmacy,'batches',_payload,NULL);
 ELSE
  IF _branch IS NOT NULL THEN RAISE EXCEPTION 'Expenses require business-wide access'; END IF;
  IF _pharmacy IS NOT NULL THEN PERFORM require_business_permission(_pharmacy,NULL,'expenses.manage',true); END IF;
  IF coalesce((_payload->>'amount')::numeric,0)<=0 OR (_payload->>'amount')::numeric::text IN ('NaN','Infinity','-Infinity') OR length(trim(coalesce(_payload->>'category','')))=0 THEN RAISE EXCEPTION 'Expense amount and category are required'; END IF;
  INSERT INTO expenses(id,pharmacy_id,recorded_by,category,amount,description,expense_date)
  VALUES(_id,_pharmacy,auth.uid(),left(_payload->>'category',120),(_payload->>'amount')::numeric,left(_payload->>'description',5000),(_payload->>'expense_date')::date) RETURNING id INTO result_id;
 END IF;
 result_value:=jsonb_build_object('id',result_id,'kind',_kind,'captured_at',_captured_at,'synced_at',now());
 INSERT INTO offline_operations(id,user_id,pharmacy_id,branch_id,kind,request_hash,captured_at,result) VALUES(_id,auth.uid(),_pharmacy,_branch,_kind,fingerprint,_captured_at,result_value);
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),'offline_synced',_kind,result_id::text,jsonb_build_object('operation_id',_id,'captured_at',_captured_at));
 RETURN result_value;
END $$;
REVOKE ALL ON FUNCTION public.sync_offline_operation(uuid,uuid,uuid,text,jsonb,timestamptz) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.sync_offline_operation(uuid,uuid,uuid,text,jsonb,timestamptz) TO authenticated;

CREATE FUNCTION public.delete_expense_record(_id uuid,_confirmation text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE expense expenses%ROWTYPE;
BEGIN
 IF auth.uid() IS NULL OR _confirmation IS DISTINCT FROM 'DELETE' THEN RAISE EXCEPTION 'Confirm expense deletion'; END IF;
 SELECT * INTO expense FROM expenses WHERE id=_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Expense not found'; END IF;
 IF expense.pharmacy_id IS NULL THEN
  IF NOT is_platform_admin() THEN RAISE EXCEPTION 'Administrator access required'; END IF;
 ELSE PERFORM require_business_permission(expense.pharmacy_id,NULL,'expenses.manage',true); END IF;
 DELETE FROM expenses WHERE id=_id;
 INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(expense.pharmacy_id,auth.uid(),'deleted','expenses',_id::text,jsonb_build_object('category',expense.category,'amount',expense.amount,'expense_date',expense.expense_date));
 RETURN _id;
END $$;
REVOKE ALL ON FUNCTION public.delete_expense_record(uuid,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.delete_expense_record(uuid,text) TO authenticated;
