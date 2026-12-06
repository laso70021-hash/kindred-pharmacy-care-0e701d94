BEGIN;
SET LOCAL afyadawa.rpc_definer='on';
DO $$
DECLARE actor uuid; profile uuid; before_stamp jsonb; after_stamp jsonb; checks integer:=0;
BEGIN
 IF NOT EXISTS(SELECT 1 FROM afyadawa_primary.workspace_state WHERE singleton AND runtime_environment='development') THEN RAISE EXCEPTION 'Development target required'; END IF;
 SELECT m.user_id,m.access_role_id INTO STRICT actor,profile FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id LIMIT 1;
 PERFORM set_config('request.jwt.claim.sub',actor::text,true); PERFORM set_config('request.jwt.claim.role','authenticated',true);
 PERFORM set_config('afyadawa.rpc_definer','off',true);
 before_stamp:=my_dashboard_roles();
 IF current_setting('afyadawa.rpc_definer',true)<>'off' THEN RAISE EXCEPTION 'Role read leaked elevated RLS state'; END IF; checks:=checks+1;
 PERFORM set_config('afyadawa.rpc_definer','on',true);
 UPDATE pharmacy_access_roles SET updated_at=updated_at+interval '1 second' WHERE id=profile;
 PERFORM set_config('afyadawa.rpc_definer','off',true);
 after_stamp:=my_dashboard_roles();
 IF before_stamp=after_stamp THEN RAISE EXCEPTION 'Shared profile change did not change role stamp'; END IF; checks:=checks+1;
 IF before_stamp->'roles'<>after_stamp->'roles' OR before_stamp->'owned'<>after_stamp->'owned' THEN RAISE EXCEPTION 'Profile refresh changed platform role or ownership'; END IF; checks:=checks+1;
 IF (SELECT provolatile FROM pg_proc WHERE oid='public.my_dashboard_roles()'::regprocedure)<>'s' THEN RAISE EXCEPTION 'Role polling must be read-only'; END IF; checks:=checks+1;
 RAISE NOTICE 'CLOUDHIKE_ROLE_REFRESH_CHECKS_PASSED:%',checks;
END $$;
ROLLBACK;
