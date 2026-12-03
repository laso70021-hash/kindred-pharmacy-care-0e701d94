-- A prepared identity must remain available until its possible outage sales
-- have been reconciled, even when staff access is subsequently revoked.
ALTER TABLE afyadawa_private.continuity_certificates
 ADD CONSTRAINT continuity_certificate_auth_identity FOREIGN KEY(user_id) REFERENCES auth.users(id),
 ADD CONSTRAINT continuity_certificate_profile_identity FOREIGN KEY(user_id) REFERENCES public.profiles(id);

DO $$ DECLARE definition text; BEGIN
 SELECT pg_get_functiondef('public.continuity_settle(uuid,uuid,uuid,uuid,jsonb,timestamptz,uuid,jsonb)'::regprocedure) INTO definition;
 definition:=replace(definition,'jsonb_build_object(''sub'',_user,''role'',''authenticated'')','jsonb_build_object(''sub'',_user,''role'',''service_role'')');
 EXECUTE definition;
 SELECT pg_get_functiondef('public.guard_branch_mutation()'::regprocedure) INTO definition;
 definition:=replace(definition,'BEGIN', $patch$BEGIN
 IF auth.role()='service_role' AND EXISTS(
  SELECT 1 FROM afyadawa_private.continuity_origins o JOIN afyadawa_private.continuity_certificates c ON c.id=o.certificate_id
  WHERE o.id=public.try_uuid(current_setting('afyadawa.continuity_settlement',true))
   AND c.user_id=auth.uid() AND c.pharmacy_id=NEW.pharmacy_id AND c.branch_id=NEW.branch_id
   AND ((TG_TABLE_NAME='sales' AND NEW.id=o.id AND to_jsonb(NEW)->>'cashier_id'=c.user_id::text)
    OR (TG_TABLE_NAME='inventory_batches' AND EXISTS(SELECT 1 FROM afyadawa_private.continuity_reservations r WHERE r.batch_id=NEW.id AND r.pharmacy_id=c.pharmacy_id AND r.branch_id=c.branch_id)))
 ) THEN RETURN NEW; END IF;
 $patch$);
 EXECUTE definition;
END $$;
