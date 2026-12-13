-- Historical expenses and operations queued by earlier clients have no method.
ALTER TABLE public.expenses ADD COLUMN payment_method text
  CHECK (payment_method IN ('cash','mobile','bank','cheque','others'));

DO $migration$
DECLARE
  definition text := pg_get_functiondef('afyadawa_auth_impl.source_5bf70bd85e08432c96f3(uuid,uuid,uuid,text,jsonb,timestamptz)'::regprocedure);
  columns_sql text := 'INSERT INTO expenses(id,pharmacy_id,recorded_by,category,amount,description,expense_date)';
  values_sql text := $old$(_payload->>'expense_date')::date) RETURNING id INTO result_id;$old$;
BEGIN
  IF strpos(definition,columns_sql)=0 OR strpos(definition,values_sql)=0 THEN
    RAISE EXCEPTION 'Review offline expense insertion before applying payment method';
  END IF;
  definition := replace(definition,columns_sql,$new$
    IF _payload->>'payment_method' NOT IN ('cash','mobile','bank','cheque','others') THEN
      RAISE EXCEPTION 'Invalid expense payment method';
    END IF;
    INSERT INTO expenses(id,pharmacy_id,recorded_by,category,amount,description,expense_date,payment_method)$new$);
  EXECUTE replace(definition,values_sql,$new$(_payload->>'expense_date')::date,_payload->>'payment_method') RETURNING id INTO result_id;$new$);
END $migration$;
