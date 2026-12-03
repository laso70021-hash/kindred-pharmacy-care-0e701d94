-- Preserve the inspected import workflow, transaction rollback, tenant checks and audit.
-- Non-empty source categories are explicit names, not failed references. Create them
-- only inside the user's confirmed import, through the existing permission-checked API.
do $migration$
declare definition text; updated text;
begin
  definition := pg_get_functiondef('public.import_business_rows(uuid,text,jsonb,text,text)'::regprocedure);
  updated := replace(definition, '   PERFORM public.save_business_entry(_pharmacy,_module,r,NULL);', $replacement$
   IF _module='products' THEN
    -- Serialize business catalogue writes so concurrent files cannot create duplicate categories.
    PERFORM 1 FROM public.pharmacies WHERE id=_pharmacy FOR UPDATE;
    IF nullif(btrim(r->>'category_name'),'') IS NOT NULL THEN
     IF length(btrim(r->>'category_name'))>200 THEN RAISE EXCEPTION 'Category name must be 200 characters or fewer'; END IF;
     IF (SELECT count(*) FROM public.categories WHERE pharmacy_id=_pharmacy AND lower(btrim(name))=lower(btrim(r->>'category_name')))>1 THEN
      RAISE EXCEPTION 'Ambiguous category name: %',r->>'category_name';
     END IF;
     IF NOT EXISTS(SELECT 1 FROM public.categories WHERE pharmacy_id=_pharmacy AND lower(btrim(name))=lower(btrim(r->>'category_name'))) THEN
      PERFORM public.save_business_entry(_pharmacy,'categories',jsonb_build_object('name',btrim(r->>'category_name'),'slug','import-'||md5(lower(btrim(r->>'category_name'))),'is_active',true),NULL);
     END IF;
     IF NOT EXISTS(SELECT 1 FROM public.categories WHERE pharmacy_id=_pharmacy AND lower(btrim(name))=lower(btrim(r->>'category_name')) AND is_active) THEN
      RAISE EXCEPTION 'Category is inactive: %. Ask the business owner to reactivate it.',r->>'category_name';
     END IF;
     r:=jsonb_set(r,'{category_name}',to_jsonb((SELECT name FROM public.categories WHERE pharmacy_id=_pharmacy AND lower(btrim(name))=lower(btrim(r->>'category_name')))));
    END IF;
    IF nullif(btrim(r->>'unit_of_measurement'),'') IS NOT NULL THEN
     r:=jsonb_set(r,'{unit_of_measurement}',to_jsonb(coalesce(
      ('{"bot":"bottle","btl":"bottle","btls":"bottle","bottles":"bottle","pc":"piece","pcs":"piece","pieces":"piece","tab":"tablet","tabs":"tablet","tablets":"tablet","cap":"capsule","caps":"capsule","capsules":"capsule","boxes":"box","outers":"outer","packs":"pack","vials":"vial","amp":"ampoule","amps":"ampoule","ampoules":"ampoule","sachets":"sachet","tubes":"tube","strips":"strip","blisters":"blister","pairs":"pair","kits":"kit","inhalers":"inhaler","puffs":"puff","drops":"drop","syringes":"syringe","doses":"dose"}'::jsonb)->>regexp_replace(lower(btrim(r->>'unit_of_measurement')),'\.$',''),
      regexp_replace(lower(btrim(r->>'unit_of_measurement')),'\.$',''))));
    END IF;
   END IF;
   PERFORM public.save_business_entry(_pharmacy,_module,r,NULL);
$replacement$);
  if updated=definition then raise exception 'Import function contract changed; inspect before applying normalization'; end if;
  execute updated;
end $migration$;
notify pgrst,'reload schema';
