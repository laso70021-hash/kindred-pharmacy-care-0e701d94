-- An older pending invite must not undo an explicit platform role reassignment later.
DO $migration$
DECLARE definition text;
BEGIN
 definition:=pg_get_functiondef('public.admin_assign_business_role(uuid,uuid,user_role,uuid[],boolean,boolean,uuid,boolean)'::regprocedure);
 IF strpos(definition,'old_owner:=p.owner_id;')=0 THEN RAISE EXCEPTION 'Unexpected role assignment version'; END IF;
 definition:=replace(definition,'target_name text;','target_name text; retired_invites uuid[];');
 definition:=replace(definition,'old_owner:=p.owner_id;',
  'WITH retired AS (UPDATE pharmacy_invites SET status=''revoked'' WHERE pharmacy_id=p.id AND status=''pending'' AND lower(email)=(SELECT lower(email) FROM auth.users WHERE id=_user) RETURNING id) SELECT coalesce(array_agg(id),''{}''::uuid[]) INTO retired_invites FROM retired; old_owner:=p.owner_id;');
 definition:=replace(definition,'''removed_platform_admin'',_remove_platform_admin)', '''removed_platform_admin'',_remove_platform_admin,''retired_invitations'',retired_invites)');
 EXECUTE definition;
END $migration$;
