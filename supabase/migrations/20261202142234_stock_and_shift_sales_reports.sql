-- Preserve the installed permission, subscription and stock snapshot logic.
DO $$
DECLARE definition text;
BEGIN
 SELECT replace(pg_get_functiondef('public.create_sale(uuid,uuid,jsonb,text,numeric,text)'::regprocedure), E'\r\n', E'\n') INTO definition;
 IF position('IF _need > 0 THEN' IN definition)=0 THEN
  IF position('    _sub := _sub + _p.selling_price*_qty;' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected create_sale definition'; END IF;
  definition:=replace(definition,'    _sub := _sub + _p.selling_price*_qty;',
    E'    IF _need > 0 THEN RAISE EXCEPTION USING ERRCODE = ''PST01'', MESSAGE = ''Stock changed. The complete sale was rejected; no stock or payment was saved.''; END IF;\n    _sub := _sub + _p.selling_price*_qty;');
  definition:=replace(definition,'ORDER BY expiry_date FOR UPDATE','ORDER BY expiry_date, id FOR UPDATE');
  definition:=replace(definition,$old$IF _qty > _stock THEN RAISE EXCEPTION 'Only % of % left in this branch', _stock, _p.name; END IF;$old$,
    $new$IF _qty > _stock THEN RAISE EXCEPTION USING ERRCODE = 'PST01', MESSAGE = format('Only %s of %s left in this branch', _stock, _p.name); END IF;$new$);
  EXECUTE definition;
 END IF;
 -- A persisted rejection receipt distinguishes a rolled-back sale from a lost response.
 SELECT replace(pg_get_functiondef('public.sync_offline_operation(uuid,uuid,uuid,text,jsonb,timestamptz)'::regprocedure), E'\r\n', E'\n') INTO definition;
 IF position('confirmed_rejection' IN definition)=0 THEN
  IF position(E' IF _kind=''sale'' THEN' IN definition)=0 OR position(' result_value:=jsonb_build_object' IN definition)=0 THEN RAISE EXCEPTION 'Unexpected offline sync definition'; END IF;
  definition:=replace(definition,E' IF _kind=''sale'' THEN', E' BEGIN -- confirmed_rejection subtransaction\n IF _kind=''sale'' THEN');
  definition:=replace(definition,' result_value:=jsonb_build_object',
    E' EXCEPTION WHEN SQLSTATE ''PST01'' OR SQLSTATE ''P0001'' THEN\n  result_value:=jsonb_build_object(''status'',''rejected'',''code'',SQLSTATE,''message'',SQLERRM,''synced_at'',now());\n  INSERT INTO offline_operations(id,user_id,pharmacy_id,branch_id,kind,request_hash,captured_at,result) VALUES(_id,auth.uid(),_pharmacy,_branch,_kind,fingerprint,_captured_at,result_value);\n  INSERT INTO audit_logs(pharmacy_id,user_id,action,entity,entity_id,details) VALUES(_pharmacy,auth.uid(),''offline_rejected'',_kind,_id::text,result_value);\n  RETURN result_value;\n END;\n result_value:=jsonb_build_object');
  EXECUTE definition;
 END IF;
END $$;

CREATE TABLE public.shift_sales_reports (
 shift_id uuid NOT NULL REFERENCES public.employee_shifts(id),
 pharmacy_id uuid NOT NULL REFERENCES public.pharmacies(id),
 branch_id uuid REFERENCES public.branches(id),
 revision integer NOT NULL CHECK(revision>0),
 status text NOT NULL CHECK(status IN ('ready','failed')),
 payload jsonb NOT NULL DEFAULT '{}',
 last_error text,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(shift_id,revision)
);
ALTER TABLE public.shift_sales_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY shift_sales_report_read ON public.shift_sales_reports FOR SELECT TO authenticated
 USING(public.can_reconcile_shift(pharmacy_id,branch_id));
REVOKE ALL ON public.shift_sales_reports FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.shift_sales_reports TO authenticated;

CREATE FUNCTION afyadawa_private.build_shift_sales_report(_shift uuid) RETURNS jsonb
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public,pg_temp AS $$
 SELECT jsonb_build_object('shift_id',s.id,'started_at',s.started_at,'ended_at',s.ended_at,
 'summary',(SELECT jsonb_build_object('transactions',count(*),'net',coalesce(sum(t.total-t.tax),0),'tax',coalesce(sum(t.tax),0),'discounts',coalesce(sum(t.discount),0)) FROM sales t WHERE t.shift_id=s.id AND t.pharmacy_id=s.pharmacy_id AND t.payment_status IN ('paid','completed')),
 'products',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.name) FROM (
  SELECT i.product_id,coalesce(i.report_product_name,p.name,'Historical product') name,
   sum(i.quantity) quantity,sum(i.total_price) sales_before_invoice_discount
  FROM sale_items i JOIN sales t ON t.id=i.sale_id LEFT JOIN products p ON p.id=i.product_id AND p.pharmacy_id=s.pharmacy_id
  WHERE t.shift_id=s.id AND t.pharmacy_id=s.pharmacy_id AND t.payment_status IN ('paid','completed')
  GROUP BY i.product_id,coalesce(i.report_product_name,p.name,'Historical product')
 ) r),'[]'),
 'payments',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.method) FROM (
  SELECT p.payment_method method,count(DISTINCT t.id) transactions,sum(p.amount) amount
  FROM sale_payments p JOIN sales t ON t.id=p.sale_id WHERE t.shift_id=s.id AND t.pharmacy_id=s.pharmacy_id AND t.payment_status IN ('paid','completed') GROUP BY p.payment_method
 ) r),'[]')) FROM employee_shifts s WHERE s.id=_shift AND s.ended_at IS NOT NULL
$$;
REVOKE ALL ON FUNCTION afyadawa_private.build_shift_sales_report(uuid) FROM PUBLIC,anon,authenticated;

CREATE FUNCTION afyadawa_private.save_shift_sales_report() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE next_revision integer;
BEGIN
 IF NEW.ended_at IS NULL OR (OLD.ended_at IS NOT DISTINCT FROM NEW.ended_at AND OLD.review_status IS NOT DISTINCT FROM NEW.review_status AND OLD.review_note IS NOT DISTINCT FROM NEW.review_note) THEN RETURN NEW; END IF;
 SELECT coalesce(max(revision),0)+1 INTO next_revision FROM shift_sales_reports WHERE shift_id=NEW.id;
 BEGIN
  INSERT INTO shift_sales_reports(shift_id,pharmacy_id,branch_id,revision,status,payload)
  VALUES(NEW.id,NEW.pharmacy_id,NEW.branch_id,next_revision,'ready',afyadawa_private.build_shift_sales_report(NEW.id));
 EXCEPTION WHEN OTHERS THEN
  INSERT INTO shift_sales_reports(shift_id,pharmacy_id,branch_id,revision,status,last_error)
  VALUES(NEW.id,NEW.pharmacy_id,NEW.branch_id,next_revision,'failed','Report generation failed. An authorized manager can retry.');
 END;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION afyadawa_private.save_shift_sales_report() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER save_closed_shift_sales_report AFTER UPDATE ON public.employee_shifts FOR EACH ROW EXECUTE FUNCTION afyadawa_private.save_shift_sales_report();

CREATE FUNCTION public.end_shift_sales_report(_shift uuid,_retry boolean DEFAULT false) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=public,pg_temp AS $$
DECLARE s employee_shifts; r shift_sales_reports;
BEGIN
 SELECT * INTO s FROM employee_shifts WHERE id=_shift FOR UPDATE;
 IF auth.uid() IS NULL OR s.id IS NULL OR NOT can_reconcile_shift(s.pharmacy_id,s.branch_id) THEN RAISE EXCEPTION 'Shift report access denied'; END IF;
 IF s.ended_at IS NULL THEN RAISE EXCEPTION 'Close the shift before opening its final report'; END IF;
 SELECT * INTO r FROM shift_sales_reports WHERE shift_id=s.id ORDER BY revision DESC LIMIT 1;
 IF r.shift_id IS NULL OR (_retry AND r.status='failed') THEN
  INSERT INTO shift_sales_reports(shift_id,pharmacy_id,branch_id,revision,status,payload)
  VALUES(s.id,s.pharmacy_id,s.branch_id,coalesce(r.revision,1),'ready',afyadawa_private.build_shift_sales_report(s.id))
  ON CONFLICT(shift_id,revision) DO UPDATE SET status='ready',payload=EXCLUDED.payload,last_error=NULL RETURNING * INTO r;
 END IF;
 RETURN to_jsonb(r);
END $$;
REVOKE ALL ON FUNCTION public.end_shift_sales_report(uuid,boolean) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.end_shift_sales_report(uuid,boolean) TO authenticated;
NOTIFY pgrst,'reload schema';
