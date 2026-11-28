-- Personal status remains visible after reassignment, without revealing branch finances.
DO $migration$
DECLARE definition text; personal text := $personal$jsonb_build_object('id',s.id,'pharmacy_id',s.pharmacy_id,'branch_id',s.branch_id,'user_id',s.user_id,'status',s.status,'started_at',s.started_at,'ended_at',s.ended_at,'scheduled_minutes',s.scheduled_minutes,'extended_minutes',s.extended_minutes,'break_seconds',s.break_seconds,'break_started_at',s.break_started_at,'handover_to',s.handover_to,'handover_from_shift',s.handover_from_shift,'accepted_at',s.accepted_at,'note',null)$personal$;
BEGIN
 definition:=pg_get_functiondef('public.shift_snapshot(uuid,uuid)'::regprocedure);
 IF strpos(definition,'SELECT to_jsonb(s) INTO mine')=0 THEN RAISE EXCEPTION 'Unexpected shift snapshot version'; END IF;
 definition:=replace(definition,'SELECT to_jsonb(s) INTO mine','SELECT '||personal||' INTO mine');
 definition:=replace(definition,'AND (s.branch_id IS NULL OR can_access_branch(_pharmacy,s.branch_id));',';');
 definition:=replace(definition,'''owner'',is_pharmacy_owner(_pharmacy)',
  '''scope_warning'',CASE WHEN mine->>''branch_id'' IS NOT NULL AND NOT can_access_branch(_pharmacy,(mine->>''branch_id'')::uuid) THEN ''Your active shift belongs to a branch outside your current assignment. Ask the owner to review it.'' END,''owner'',is_pharmacy_owner(_pharmacy)');
 EXECUTE definition;
 definition:=pg_get_functiondef('public.my_open_shift()'::regprocedure);
 definition:=replace(definition,'''shift'',to_jsonb(s)','''shift'','||personal);
 EXECUTE definition;
END $migration$;
