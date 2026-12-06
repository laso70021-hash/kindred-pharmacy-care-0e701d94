-- Forward fix: admin order charts include POS, purchase and wholesale orders.
-- Bundle administrator overview reads to avoid startup request waterfalls.
-- Compact platform metrics. No document contents or tenant records are exposed.
CREATE OR REPLACE FUNCTION public.admin_dashboard_records(_from date DEFAULT NULL,_to date DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $fn$
DECLARE prior text:=coalesce(current_setting('afyadawa.rpc_definer',true),'off'); answer jsonb;
BEGIN
 IF auth.uid() IS NULL OR NOT public.is_platform_admin() THEN RAISE EXCEPTION USING ERRCODE='42501',MESSAGE='Platform administrator required for platform dashboard metrics'; END IF;
 IF _from IS NOT NULL AND _to IS NOT NULL AND _from>_to THEN RAISE EXCEPTION 'Invalid reporting period'; END IF;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 WITH valid_sales AS MATERIALIZED (
  SELECT id,pharmacy_id,total,(created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date AS day FROM sales WHERE coalesce(payment_status,'') NOT IN ('refunded','cancelled','void')
 ), period_sales AS MATERIALIZED (SELECT * FROM valid_sales WHERE (_from IS NULL OR day>=_from) AND (_to IS NULL OR day<=_to)),
 order_rows AS MATERIALIZED (
  SELECT (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date AS day FROM sales
  UNION ALL SELECT coalesce(order_date,(created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date) FROM purchase_orders
  UNION ALL SELECT (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date FROM wholesale_orders
 ), period_orders AS (SELECT day FROM order_rows WHERE (_from IS NULL OR day>=_from) AND (_to IS NULL OR day<=_to)),
 sales_days AS (SELECT day,sum(total) sales FROM period_sales GROUP BY day),
 order_days AS (SELECT day,count(*) orders FROM period_orders GROUP BY day),
 daily AS (SELECT coalesce(s.day,o.day) AS day,coalesce(s.sales,0) sales,coalesce(o.orders,0) orders FROM sales_days s FULL JOIN order_days o ON o.day=s.day),
 businesses AS (SELECT s.pharmacy_id id,p.name,sum(s.total) amount FROM period_sales s JOIN pharmacies p ON p.id=s.pharmacy_id GROUP BY s.pharmacy_id,p.name ORDER BY sum(s.total) DESC,s.pharmacy_id LIMIT 10),
 top_products AS (SELECT i.product_id id,coalesce(p.name,'Deleted product') name,sum(i.total_price) amount FROM sale_items i JOIN period_sales s ON s.id=i.sale_id LEFT JOIN products p ON p.id=i.product_id GROUP BY i.product_id,p.name ORDER BY sum(i.total_price) DESC,i.product_id LIMIT 10)
 SELECT jsonb_build_object(
  'userCount',(SELECT count(*) FROM profiles),
  'usersInPeriod',(SELECT count(*) FROM profiles WHERE (_from IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date>=_from) AND (_to IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date<=_to)),
  'features',coalesce((SELECT jsonb_agg(to_jsonb(f) ORDER BY created_at) FROM ai_features f),'[]'::jsonb),
  'recommendations',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY created_at DESC) FROM ai_recommendations r),'[]'::jsonb),
  'activity',coalesce((SELECT jsonb_agg(jsonb_build_object('id',a.id,'title',a.action||': '||a.entity,'type','system','time',a.created_at) ORDER BY a.created_at DESC) FROM (SELECT id,action,entity,created_at FROM audit_logs WHERE (_from IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date>=_from) AND (_to IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date<=_to) ORDER BY created_at DESC LIMIT 25) a),'[]'::jsonb),
  'requestCount',(SELECT count(*) FROM covlo_usage_audits WHERE status='completed' AND (_from IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date>=_from) AND (_to IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date<=_to)),
  'safetyCount',(SELECT count(*) FROM ai_recommendations WHERE status='pending' AND category IN ('safety','expiry')),
  'restockCount',(SELECT count(*) FROM ai_recommendations WHERE status='pending' AND category='inventory'),
  'revenue',coalesce((SELECT sum(amount_tzs) FROM subscription_payments WHERE status='confirmed' AND (_from IS NULL OR (reviewed_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date>=_from) AND (_to IS NULL OR (reviewed_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date<=_to)),0),
  'payments',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'amount',amount_tzs,'confirmedAt',reviewed_at)) FROM subscription_payments WHERE status='confirmed'),'[]'::jsonb),
  'salesAll',coalesce((SELECT sum(total) FROM valid_sales),0),
  'salesPeriod',coalesce((SELECT sum(total) FROM period_sales),0),
  'ordersAll',(SELECT count(*) FROM sales)+(SELECT count(*) FROM purchase_orders)+(SELECT count(*) FROM wholesale_orders),
  'stockAlerts',(SELECT count(*) FROM inventory_batches WHERE quantity<=20 OR expiry_date<=current_date+90),
  'ocr',(SELECT count(*) FROM covlo_document_reviews WHERE chunks IS NOT NULL AND chunks NOT IN ('{}'::jsonb,'[]'::jsonb,'null'::jsonb) AND (_from IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date>=_from) AND (_to IS NULL OR (created_at AT TIME ZONE 'Africa/Dar_es_Salaam')::date<=_to)),
  'daily',coalesce((SELECT jsonb_agg(to_jsonb(d) ORDER BY day) FROM daily d),'[]'::jsonb),
  'businesses',coalesce((SELECT jsonb_agg(to_jsonb(b)) FROM businesses b),'[]'::jsonb),
  'products',coalesce((SELECT jsonb_agg(to_jsonb(p)) FROM top_products p),'[]'::jsonb)
 ) INTO answer;
 PERFORM set_config('afyadawa.rpc_definer',prior,true); RETURN answer;
EXCEPTION WHEN OTHERS THEN PERFORM set_config('afyadawa.rpc_definer',prior,true); RAISE;
END $fn$;
REVOKE ALL ON FUNCTION public.admin_dashboard_records(date,date) FROM PUBLIC;
-- Native API checks the original-grant metadata before invoking any function.
UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
 (SELECT coalesce(jsonb_agg(f),'[]'::jsonb) FROM jsonb_array_elements(document->'functions') f WHERE f->>'name'<>'admin_dashboard_records') ||
 jsonb_build_array(jsonb_build_object('schema','public','name','admin_dashboard_records','signature','public.admin_dashboard_records(date,date)','identityArguments','_from date, _to date','arguments','_from date DEFAULT NULL, _to date DEFAULT NULL','returnType','jsonb','definition',pg_get_functiondef('public.admin_dashboard_records(date,date)'::regprocedure),'privileges',jsonb_build_array('authenticated')))) WHERE singleton;
