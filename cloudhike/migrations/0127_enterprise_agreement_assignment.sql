-- Assign services when an administrator saves an agreement. No bulk reactivation:
-- existing agreements keep their status until explicitly saved by an administrator.
-- Retain raw request payloads so historical idempotent retries remain valid.
DO $$
DECLARE definition text;
  old_expression text := 'coalesce((_payload->>''active'')::boolean,false)';
  new_expression text := $expression$(
    coalesce(jsonb_array_length(_payload->'features'),0)>0
    OR nullif(_payload->>'ends_at','') IS NOT NULL
    OR (_payload->>'price_tzs') IS NOT NULL
    OR (_payload->>'max_branches') IS NOT NULL
    OR (_payload->>'max_employees') IS NOT NULL
    OR (_payload->>'ai_monthly_tokens') IS NOT NULL
  )$expression$;
BEGIN
  SELECT pg_get_functiondef('public.admin_save_enterprise(uuid,integer,jsonb,uuid)'::regprocedure)
    INTO definition;
  IF position(old_expression IN definition)=0 THEN
    RAISE EXCEPTION 'Enterprise agreement save contract changed';
  END IF;
  EXECUTE replace(definition,old_expression,new_expression);
END $$;

UPDATE afyadawa_primary.source_metadata SET document=jsonb_set(document,'{functions}',
  (SELECT jsonb_agg(CASE WHEN f->>'name'='admin_save_enterprise' THEN
    jsonb_set(f,'{definition}',to_jsonb(pg_get_functiondef('public.admin_save_enterprise(uuid,integer,jsonb,uuid)'::regprocedure)))
    ELSE f END) FROM jsonb_array_elements(document->'functions') f)) WHERE singleton;
