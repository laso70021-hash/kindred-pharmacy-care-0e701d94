DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.continuity_settle(uuid,uuid,uuid,uuid,jsonb,timestamptz,uuid,jsonb)'::regprocedure) INTO definition;
 definition:=replace(definition,'GROUP BY x->>''product_id''','GROUP BY (x->>''product_id'')::uuid');
 definition:=replace(definition,'a->>''product_id''=line->>''product_id''','(a->>''product_id'')::uuid=(line->>''product_id'')::uuid');
 definition:=replace(definition,'x->>''product_id''=a->>''product_id''','(x->>''product_id'')::uuid=(a->>''product_id'')::uuid');
 definition:=replace(definition,'x->>''product_id''=reserved.product_id::text','(x->>''product_id'')::uuid=reserved.product_id');
 EXECUTE definition;
END $$;
