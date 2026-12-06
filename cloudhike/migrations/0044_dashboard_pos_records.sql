-- Authorize each warehouse once, then read its sales and children in one scoped
-- operation. Generic nested projections repeated RLS checks for every line.
CREATE FUNCTION public.dashboard_pos_records(_pharmacy uuid,_branches uuid[],_starts_at timestamptz,_ends_at timestamptz,_include_costs boolean DEFAULT true) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); allowed uuid[]; finance uuid[]; costs uuid[]; answer jsonb;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in to read sales' USING ERRCODE='42501'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 IF NOT (user_belongs_to_pharmacy(_pharmacy) OR is_platform_admin()) THEN RAISE EXCEPTION 'Business access denied' USING ERRCODE='42501'; END IF;
 IF _starts_at IS NULL OR _ends_at IS NULL OR _ends_at<=_starts_at OR coalesce(cardinality(_branches),0)>500 THEN RAISE EXCEPTION 'Invalid sales reporting scope'; END IF;
 SELECT coalesce(array_agg(b.id),'{}'),coalesce(array_agg(b.id) FILTER(WHERE has_business_permission(_pharmacy,b.id,'reports.finance',false)),'{}'),coalesce(array_agg(b.id) FILTER(WHERE _include_costs AND has_business_permission(_pharmacy,b.id,'prices.buying',false)),'{}') INTO allowed,finance,costs
 FROM branches b WHERE b.pharmacy_id=_pharmacy AND (_branches IS NULL OR b.id=ANY(_branches)) AND can_access_branch(_pharmacy,b.id) AND has_business_permission(_pharmacy,b.id,'sales.history',false) AND has_business_permission(_pharmacy,b.id,'prices.selling',false);
 IF cardinality(allowed)=0 AND coalesce(cardinality(_branches),1)>0 THEN RAISE EXCEPTION 'Sales history and selling-price access required in an assigned warehouse' USING ERRCODE='42501'; END IF;
 WITH scoped AS (SELECT s.* FROM sales s WHERE s.pharmacy_id=_pharmacy AND s.branch_id=ANY(allowed) AND (s.branch_id=ANY(finance) OR s.cashier_id=auth.uid())),
 sale_rows AS (SELECT s.id,s.invoice_number,s.total,s.tax,s.created_at,s.cashier_id,s.customer_id,s.branch_id,s.payment_method,s.payment_status,s.shift_id,
   coalesce((SELECT jsonb_agg(jsonb_build_object('product_id',i.product_id,'total_price',i.total_price,'quantity',i.quantity,'report_product_name',i.report_product_name) || CASE WHEN s.branch_id=ANY(costs) THEN jsonb_build_object('report_unit_cost',i.report_unit_cost) ELSE '{}'::jsonb END ORDER BY i.id) FROM sale_items i WHERE i.sale_id=s.id),'[]') sale_items
   FROM scoped s WHERE s.payment_status IS DISTINCT FROM 'refunded' AND s.created_at>=_starts_at AND s.created_at<_ends_at),
 payment_rows AS (SELECT p.id,p.sale_id,p.amount,p.payment_method,p.paid_at,jsonb_build_object('invoice_number',s.invoice_number,'payment_status',s.payment_status) sales FROM sale_payments p JOIN scoped s ON s.id=p.sale_id WHERE p.paid_at>=_starts_at AND p.paid_at<_ends_at)
 SELECT jsonb_build_object('sales',coalesce((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.id) FROM sale_rows s),'[]'),'payments',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.id) FROM payment_rows p),'[]')) INTO answer;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $$;
REVOKE ALL ON FUNCTION public.dashboard_pos_records(uuid,uuid[],timestamptz,timestamptz,boolean) FROM PUBLIC;
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',(document->'functions')||
 (SELECT jsonb_agg(jsonb_build_object('schema','public','name',p.proname,'signature',p.oid::regprocedure::text,'identityArguments',pg_get_function_identity_arguments(p.oid),'arguments',pg_get_function_arguments(p.oid),'returnType',pg_get_function_result(p.oid),'definition',pg_get_functiondef(p.oid),'privileges',jsonb_build_array('authenticated'))) FROM pg_proc p WHERE p.oid='public.dashboard_pos_records(uuid,uuid[],timestamptz,timestamptz,boolean)'::regprocedure)) WHERE singleton;
