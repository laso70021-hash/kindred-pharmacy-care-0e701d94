CREATE OR REPLACE FUNCTION public.can_see_delivery(_job uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM delivery_jobs j LEFT JOIN sales s ON s.id=j.sale_id LEFT JOIN wholesale_orders o ON o.id=j.wholesale_order_id WHERE j.id=_job AND (has_business_permission(j.pharmacy_id,coalesce(j.pickup_branch_id,s.branch_id),'deliveries.view') OR has_business_permission(j.buyer_pharmacy_id,o.branch_id,'deliveries.view')));
$$;
CREATE FUNCTION public.can_manage_delivery(_job uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT auth.uid() IS NOT NULL AND EXISTS(SELECT 1 FROM delivery_jobs j LEFT JOIN sales s ON s.id=j.sale_id LEFT JOIN wholesale_orders o ON o.id=j.wholesale_order_id WHERE j.id=_job AND (has_business_permission(j.pharmacy_id,coalesce(j.pickup_branch_id,s.branch_id),'deliveries.manage',true) OR has_business_permission(j.buyer_pharmacy_id,o.branch_id,'deliveries.manage',true)));
$$;
REVOKE ALL ON FUNCTION public.can_manage_delivery(uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.can_manage_delivery(uuid) TO authenticated;
DROP POLICY IF EXISTS "delivery jobs visible to parties" ON public.delivery_jobs;
CREATE POLICY delivery_jobs_scoped ON public.delivery_jobs FOR SELECT TO authenticated USING(can_see_delivery(id));
CREATE POLICY legacy_deliveries_scoped ON public.deliveries AS RESTRICTIVE FOR SELECT TO authenticated USING(EXISTS(SELECT 1 FROM sales s WHERE s.id=deliveries.sale_id AND s.pharmacy_id=deliveries.pharmacy_id AND has_business_permission(s.pharmacy_id,s.branch_id,'deliveries.view')) OR has_business_permission(pharmacy_id,NULL,'deliveries.view'));
DROP POLICY IF EXISTS membership_access_read ON public.pharmacy_memberships;
CREATE POLICY membership_access_read ON public.pharmacy_memberships FOR SELECT TO authenticated USING(user_id=auth.uid() OR has_business_permission(pharmacy_id,NULL,'staff.view'));
CREATE OR REPLACE FUNCTION public.create_delivery_job(_pharmacy uuid, _order uuid, _dropoff text, _recipient text, _phone text, _lat double precision, _lng double precision, _note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE v_id uuid; v_trk text; v_buyer uuid; v_pickup text; v_branch uuid;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,NULL,'deliveries.manage',true);

 IF NOT public.can_write_pharmacy(_pharmacy, ARRAY['manager','pharmacist','cashier','inventory_manager']::public.user_role[]) AND NOT public.is_platform_admin() THEN RAISE EXCEPTION 'You cannot create deliveries for this business'; END IF;
 IF coalesce(trim(_dropoff),'')='' THEN RAISE EXCEPTION 'Delivery address is required'; END IF;
 IF _order IS NOT NULL THEN
  SELECT buyer_pharmacy_id INTO v_buyer FROM public.wholesale_orders WHERE id=_order AND supplier_id=_pharmacy;
  IF NOT FOUND THEN RAISE EXCEPTION 'Order not found for this supplier'; END IF;
  IF EXISTS(SELECT 1 FROM public.delivery_jobs WHERE wholesale_order_id=_order AND status<>'cancelled') THEN RAISE EXCEPTION 'This order already has a delivery'; END IF;
 END IF;
 SELECT b.id,coalesce(nullif(trim(b.address),''),nullif(concat_ws(', ',nullif(trim(p.address),''),nullif(trim(p.city),'')),'')) INTO v_branch,v_pickup
 FROM public.pharmacies p LEFT JOIN LATERAL (SELECT id,address FROM public.branches WHERE pharmacy_id=p.id AND is_main=true ORDER BY created_at,id LIMIT 1) b ON true WHERE p.id=_pharmacy;
 v_trk:=public.next_tracking_number(_pharmacy);
 INSERT INTO public.delivery_jobs(tracking_number,pharmacy_id,buyer_pharmacy_id,wholesale_order_id,pickup_branch_id,pickup_address,dropoff_address,recipient_name,recipient_phone,dropoff_lat,dropoff_lng,note,created_by)
 VALUES(v_trk,_pharmacy,v_buyer,_order,v_branch,v_pickup,trim(_dropoff),nullif(trim(_recipient),''),nullif(trim(_phone),''),_lat,_lng,nullif(trim(_note),''),auth.uid()) RETURNING id INTO v_id;
 INSERT INTO public.delivery_job_events(job_id,status,actor_id,note) VALUES(v_id,'pending',auth.uid(),'Tracking number '||v_trk||' created');
 RETURN v_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.shift_action(_pharmacy uuid, _action text, _branch uuid DEFAULT NULL::uuid, _minutes integer DEFAULT NULL::integer, _to_user uuid DEFAULT NULL::uuid, _note text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); new_id uuid; mgr boolean;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,coalesce(_branch,(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND pharmacy_id=_pharmacy AND ended_at IS NULL LIMIT 1),(SELECT id FROM branches WHERE pharmacy_id=_pharmacy AND can_access_branch(_pharmacy,id) ORDER BY is_main DESC,created_at LIMIT 1)),'shifts.view',true);

  IF uid IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
  IF NOT public.user_belongs_to_pharmacy(_pharmacy) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF NOT public.pharmacy_is_current(_pharmacy) THEN RAISE EXCEPTION 'Account is read-only until payment is confirmed'; END IF;
  mgr := public.is_pharmacy_owner(_pharmacy) OR public.has_pharmacy_role(_pharmacy, ARRAY['manager']::public.user_role[]);

  IF _action = 'start' THEN
    IF _branch IS NOT NULL AND NOT public.can_access_branch(_pharmacy, _branch) THEN RAISE EXCEPTION 'No access to this branch'; END IF;
    -- accept a pending handover addressed to me
    SELECT * INTO s FROM public.employee_shifts WHERE pharmacy_id = _pharmacy AND handover_to = uid AND accepted_at IS NULL AND status = 'transferred' ORDER BY ended_at DESC LIMIT 1 FOR UPDATE;
    BEGIN
      INSERT INTO public.employee_shifts(pharmacy_id, branch_id, user_id, started_at, scheduled_minutes, handover_from_shift)
      VALUES (_pharmacy, COALESCE(_branch, s.branch_id), uid, COALESCE(s.ended_at, t), GREATEST(COALESCE(_minutes, 480), 30), s.id)
      RETURNING id INTO new_id;
    EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'You already have an open shift'; END;
    IF s.id IS NOT NULL THEN
      UPDATE public.employee_shifts SET accepted_at = t, updated_at = t WHERE id = s.id;
      INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, note) VALUES (s.id, _pharmacy, uid, 'handover_accepted', 'Accepted at ' || t::text);
    END IF;
    INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes) VALUES (new_id, _pharmacy, uid, 'start', _minutes);
    RETURN new_id;
  END IF;

  SELECT * INTO s FROM public.employee_shifts WHERE user_id = uid AND pharmacy_id = _pharmacy AND ended_at IS NULL FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No open shift'; END IF;

  IF _action = 'break' THEN
    IF s.status = 'on_break' THEN RAISE EXCEPTION 'Already on break'; END IF;
    UPDATE public.employee_shifts SET status = 'on_break', break_started_at = t, updated_at = t WHERE id = s.id;
  ELSIF _action = 'resume' THEN
    IF s.status <> 'on_break' THEN RAISE EXCEPTION 'Not on break'; END IF;
    UPDATE public.employee_shifts SET status = 'active', break_seconds = break_seconds + EXTRACT(EPOCH FROM t - break_started_at)::int, break_started_at = NULL, updated_at = t WHERE id = s.id;
  ELSIF _action = 'extend' THEN
    IF COALESCE(_minutes, 0) <= 0 OR _minutes > 720 THEN RAISE EXCEPTION 'Extension must be 1–720 minutes'; END IF;
    IF NOT mgr AND COALESCE(trim(_note), '') = '' THEN RAISE EXCEPTION 'Give the name of the manager who authorised the extension'; END IF;
    UPDATE public.employee_shifts SET extended_minutes = extended_minutes + _minutes, updated_at = t WHERE id = s.id;
  ELSIF _action IN ('end', 'transfer') THEN
    IF _action = 'transfer' THEN
      IF _to_user IS NULL OR _to_user = uid THEN RAISE EXCEPTION 'Choose the incoming employee'; END IF;
      IF NOT EXISTS (SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id = _pharmacy AND m.user_id = _to_user AND COALESCE(m.is_active, true))
         AND NOT EXISTS (SELECT 1 FROM public.pharmacies p WHERE p.id = _pharmacy AND p.owner_id = _to_user) THEN
        RAISE EXCEPTION 'Incoming employee is not on this team'; END IF;
    END IF;
    UPDATE public.employee_shifts SET
      status = CASE WHEN _action = 'transfer' THEN 'transferred' ELSE 'ended' END,
      ended_at = t,
      break_seconds = break_seconds + CASE WHEN break_started_at IS NOT NULL THEN EXTRACT(EPOCH FROM t - break_started_at)::int ELSE 0 END,
      break_started_at = NULL, handover_to = CASE WHEN _action = 'transfer' THEN _to_user END, note = COALESCE(_note, note), updated_at = t
    WHERE id = s.id;
    IF _action = 'transfer' THEN
      PERFORM public.notify_user(_to_user, _pharmacy, 'info', 'Shift handed over to you', 'Start your shift to accept the handover.', NULL);
    END IF;
  ELSE RAISE EXCEPTION 'Unknown shift action'; END IF;

  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, target_user, note) VALUES (s.id, _pharmacy, uid, _action, _minutes, _to_user, _note);
  RETURN s.id;
END $function$
;
CREATE OR REPLACE FUNCTION public.ping_delivery_location(_job uuid, _lat double precision, _lng double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 IF _lat IS NULL OR _lng IS NULL THEN RAISE EXCEPTION 'GPS coordinates are required'; END IF; PERFORM public.validate_delivery_coordinates(_lat,_lng); UPDATE public.delivery_jobs j SET rider_lat=_lat,rider_lng=_lng,rider_seen_at=now(),updated_at=now() WHERE id=_job AND rider_id=auth.uid() AND assignment_state='assigned' AND public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) AND public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') AND public.delivery_workflow_status(j.status) IN ('in_process','pickup','in_transit','arrived','returning'); IF NOT FOUND THEN RAISE EXCEPTION 'GPS rejected: delivery is not active or you are not its assigned active rider'; END IF; END $function$
;
CREATE OR REPLACE FUNCTION public.record_shift_cash(_kind text, _amount numeric, _note text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; id uuid;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM employee_shifts WHERE user_id=auth.uid() AND ended_at IS NULL LIMIT 1),(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND ended_at IS NULL LIMIT 1),'shifts.view',true);

  IF _kind NOT IN ('paid_out','drop','refund') THEN RAISE EXCEPTION 'Unknown cash movement'; END IF;
  IF COALESCE(_amount, 0) <= 0 THEN RAISE EXCEPTION 'Amount must be above zero'; END IF;
  IF COALESCE(trim(_note), '') = '' THEN RAISE EXCEPTION 'Add a reason'; END IF;
  SELECT * INTO s FROM public.employee_shifts WHERE user_id = uid AND ended_at IS NULL FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Start a shift first'; END IF;
  INSERT INTO public.shift_cash_movements(shift_id, pharmacy_id, kind, amount, note, created_by) VALUES (s.id, s.pharmacy_id, _kind, _amount, trim(_note), uid) RETURNING shift_cash_movements.id INTO id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, note) VALUES (s.id, s.pharmacy_id, uid, 'cash_' || _kind, _amount || ' — ' || trim(_note));
  RETURN id;
END $function$
;
CREATE OR REPLACE FUNCTION public.close_shift(_counted numeric, _note text, _to_user uuid, _handover_cash numeric, _handover jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); summ jsonb; expct numeric; diff numeric;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM employee_shifts WHERE user_id=auth.uid() AND ended_at IS NULL LIMIT 1),(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND ended_at IS NULL LIMIT 1),'shifts.view',true);

  SELECT * INTO s FROM public.employee_shifts WHERE user_id = uid AND ended_at IS NULL FOR UPDATE;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No open shift'; END IF;
  IF _counted IS NULL OR _counted < 0 THEN RAISE EXCEPTION 'Enter the cash you physically counted'; END IF;
  summ := public.shift_summary(s.id);
  expct := (summ->>'expected_cash')::numeric;
  diff := _counted - expct;
  IF diff <> 0 AND COALESCE(trim(_note), '') = '' THEN RAISE EXCEPTION 'Explain the cash difference'; END IF;
  IF _to_user IS NOT NULL THEN
    IF _to_user = uid THEN RAISE EXCEPTION 'Choose another employee'; END IF;
    IF NOT EXISTS (SELECT 1 FROM public.pharmacy_memberships m WHERE m.pharmacy_id = s.pharmacy_id AND m.user_id = _to_user AND COALESCE(m.is_active, true))
       AND NOT EXISTS (SELECT 1 FROM public.pharmacies p WHERE p.id = s.pharmacy_id AND p.owner_id = _to_user) THEN
      RAISE EXCEPTION 'Incoming employee is not on this team'; END IF;
    IF _handover_cash IS NULL OR _handover_cash < 0 THEN RAISE EXCEPTION 'Enter the cash handed over'; END IF;
  END IF;
  UPDATE public.employee_shifts SET
    status = CASE WHEN _to_user IS NOT NULL THEN 'transferred' ELSE 'ended' END,
    ended_at = t,
    break_seconds = break_seconds + CASE WHEN break_started_at IS NOT NULL THEN EXTRACT(EPOCH FROM t - break_started_at)::int ELSE 0 END,
    break_started_at = NULL,
    expected_cash = expct, counted_cash = _counted, cash_difference = diff, close_note = NULLIF(trim(_note), ''),
    sales_summary = summ, handover_to = _to_user, handover_cash = _handover_cash, handover_notes = _handover,
    review_status = CASE WHEN diff <> 0 THEN 'pending' ELSE 'none' END, updated_at = t
  WHERE id = s.id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, target_user, note)
  VALUES (s.id, s.pharmacy_id, uid, CASE WHEN _to_user IS NOT NULL THEN 'transfer' ELSE 'end' END, _to_user, 'Counted ' || _counted || ', expected ' || expct || ', difference ' || diff);
  IF _to_user IS NOT NULL THEN
    PERFORM public.notify_user(_to_user, s.pharmacy_id, 'info', 'Pending shift handover', 'Confirm the cash you received to start your shift.', NULL);
  END IF;
  IF diff <> 0 THEN
    PERFORM public.notify_user(p.owner_id, s.pharmacy_id, 'warning', 'Cash difference on shift ' || COALESCE(s.shift_number,''), 'Difference of ' || diff || ' needs review.', NULL)
    FROM public.pharmacies p WHERE p.id = s.pharmacy_id AND p.owner_id IS NOT NULL;
  END IF;
  RETURN s.id;
END $function$
;
CREATE OR REPLACE FUNCTION public.accept_handover(_shift uuid, _received numeric, _note text, _minutes integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE uid uuid := auth.uid(); s public.employee_shifts; t timestamptz := now(); new_id uuid;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM employee_shifts WHERE id=_shift),(SELECT branch_id FROM employee_shifts WHERE id=_shift),'shifts.view',true);

  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift FOR UPDATE;
  IF s.id IS NULL OR s.handover_to IS DISTINCT FROM uid THEN RAISE EXCEPTION 'This handover is not addressed to you'; END IF;
  IF s.accepted_at IS NOT NULL THEN RAISE EXCEPTION 'Handover already accepted'; END IF;
  IF NOT public.user_belongs_to_pharmacy(s.pharmacy_id) THEN RAISE EXCEPTION 'Not a member of this business'; END IF;
  IF _received IS NULL OR _received < 0 THEN RAISE EXCEPTION 'Enter the cash you received'; END IF;
  IF _received <> COALESCE(s.handover_cash, 0) AND COALESCE(trim(_note), '') = '' THEN RAISE EXCEPTION 'Explain the difference in cash received'; END IF;
  BEGIN
    INSERT INTO public.employee_shifts(pharmacy_id, branch_id, user_id, started_at, scheduled_minutes, handover_from_shift, opening_cash, drawer_label)
    VALUES (s.pharmacy_id, s.branch_id, uid, t, GREATEST(COALESCE(_minutes, 480), 30), s.id, _received, s.drawer_label)
    RETURNING id INTO new_id;
  EXCEPTION WHEN unique_violation THEN RAISE EXCEPTION 'End your open shift before accepting a handover'; END;
  UPDATE public.employee_shifts SET shift_number = 'SH-' || to_char(t, 'YYMMDD') || '-' || upper(substr(new_id::text, 1, 6)) WHERE id = new_id;
  UPDATE public.employee_shifts SET accepted_at = t, received_cash = _received, received_note = NULLIF(trim(_note), ''),
    review_status = CASE WHEN _received <> COALESCE(handover_cash,0) THEN 'pending' ELSE review_status END, updated_at = t WHERE id = s.id;
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, note) VALUES (s.id, s.pharmacy_id, uid, 'handover_accepted', 'Received ' || _received || ' of ' || COALESCE(s.handover_cash,0));
  INSERT INTO public.shift_events(shift_id, pharmacy_id, actor_id, action, minutes, note) VALUES (new_id, s.pharmacy_id, uid, 'start', _minutes, 'From handover, opening cash ' || _received);
  PERFORM public.notify_user(s.user_id, s.pharmacy_id, 'info', 'Handover accepted', 'Your shift handover was accepted.', NULL);
  RETURN new_id;
END $function$
;
CREATE OR REPLACE FUNCTION public.accept_delivery_offer(_job uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE j public.delivery_jobs; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF NOT public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) THEN RAISE EXCEPTION 'Only an active delivery rider of this business may accept'; END IF; IF NOT public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF; IF j.assignment_state<>'available' OR j.rider_id IS NOT NULL THEN RAISE EXCEPTION 'Delivery offer already accepted'; END IF; IF public.delivery_workflow_status(j.status)<>'in_process' THEN RAISE EXCEPTION 'Delivery is not available for acceptance'; END IF; UPDATE public.delivery_jobs SET rider_id=auth.uid(),assignment_state='assigned',accepted_at=now(),updated_at=now() WHERE id=_job; INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status) VALUES(_job,j.status,auth.uid(),'offer_accepted',j.status,j.status); END $function$
;
CREATE OR REPLACE FUNCTION public.advance_delivery_job(_job uuid, _status text, _lat double precision, _lng double precision, _note text, _signature text, _signed_name text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE j public.delivery_jobs; cur text; nxt text; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF j.rider_id IS DISTINCT FROM auth.uid() OR j.assignment_state<>'assigned' OR NOT public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) THEN RAISE EXCEPTION 'Only the assigned active rider may progress this delivery'; END IF; IF NOT public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF; PERFORM public.validate_delivery_coordinates(_lat,_lng); cur:=public.delivery_workflow_status(j.status); nxt:=CASE cur WHEN 'in_process' THEN 'pickup' WHEN 'pickup' THEN 'in_transit' WHEN 'in_transit' THEN 'arrived' WHEN 'arrived' THEN 'delivered' END; IF nxt IS NULL OR _status IS DISTINCT FROM nxt THEN RAISE EXCEPTION 'Delivery is %; exact next stage is %',j.status,coalesce(nxt,'none'); END IF; IF _status='in_transit' AND j.pickup_arrived_at IS NULL THEN RAISE EXCEPTION 'Record arrival at pickup before confirming collection'; END IF; IF _status='delivered' AND (coalesce(trim(_signed_name),'')='' OR length(_signed_name)>200 OR coalesce(_signature,'') !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$' OR length(_signature)>400000 OR substring(coalesce(_signature,'') from 23 for 11)<>'iVBORw0KGgo') THEN RAISE EXCEPTION 'The receiver must give a name and valid PNG signature'; END IF; UPDATE public.delivery_jobs SET status=_status,updated_at=now(),pickup_started_at=CASE WHEN _status='pickup' THEN now() ELSE pickup_started_at END,collected_at=CASE WHEN _status='in_transit' THEN now() ELSE collected_at END,destination_arrived_at=CASE WHEN _status='arrived' THEN now() ELSE destination_arrived_at END,delivered_at=CASE WHEN _status='delivered' THEN now() ELSE delivered_at END,signature=CASE WHEN _status='delivered' THEN _signature ELSE signature END,signed_name=CASE WHEN _status='delivered' THEN trim(_signed_name) ELSE signed_name END,rider_lat=coalesce(_lat,rider_lat),rider_lng=coalesce(_lng,rider_lng),rider_seen_at=CASE WHEN _lat IS NOT NULL THEN now() ELSE rider_seen_at END WHERE id=_job; INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,lat,lng,note) VALUES(_job,_status,auth.uid(),CASE _status WHEN 'pickup' THEN 'pickup_started' WHEN 'in_transit' THEN 'collected' WHEN 'arrived' THEN 'destination_arrived' ELSE 'completed' END,j.status,_status,_lat,_lng,nullif(trim(_note),'')); END $function$
;
CREATE OR REPLACE FUNCTION public.arrive_delivery_pickup(_job uuid, _lat double precision DEFAULT NULL::double precision, _lng double precision DEFAULT NULL::double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE j public.delivery_jobs; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF j.rider_id IS DISTINCT FROM auth.uid() OR NOT public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) THEN RAISE EXCEPTION 'Only the assigned active rider may arrive at pickup'; END IF; IF NOT public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF; IF j.status<>'pickup' OR j.pickup_arrived_at IS NOT NULL THEN RAISE EXCEPTION 'Start pickup first; pickup arrival may only be recorded once'; END IF; PERFORM public.validate_delivery_coordinates(_lat,_lng); UPDATE public.delivery_jobs SET pickup_arrived_at=now(),updated_at=now() WHERE id=_job; INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,lat,lng) VALUES(_job,j.status,auth.uid(),'pickup_arrived',j.status,j.status,_lat,_lng); END $function$
;
CREATE OR REPLACE FUNCTION public.create_sale_delivery(_sale uuid, _dropoff text, _recipient text, _phone text, _note text, _pickup_lat double precision, _pickup_lng double precision, _dropoff_lat double precision, _dropoff_lng double precision, _pickup_address text DEFAULT NULL::text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s public.sales; v uuid; pickup text; trk text;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM sales WHERE id=_sale),(SELECT branch_id FROM sales WHERE id=_sale),'sales.create',true);

 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF;
 SELECT * INTO s FROM public.sales WHERE id=_sale FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Sale not found'; END IF;
 IF NOT public.can_write_pharmacy(s.pharmacy_id,ARRAY['manager','pharmacist','cashier','inventory_manager']::public.user_role[]) OR NOT public.can_access_branch(s.pharmacy_id,s.branch_id) THEN RAISE EXCEPTION 'You cannot dispatch this sale'; END IF;
 SELECT id INTO v FROM public.delivery_jobs WHERE sale_id=_sale AND status NOT IN ('delivered','cancelled','returned'); IF FOUND THEN RETURN v; END IF;
 SELECT id INTO v FROM public.delivery_jobs WHERE sale_id=_sale AND status='delivered' ORDER BY created_at DESC LIMIT 1; IF FOUND THEN RETURN v; END IF;
 IF NOT public.pharmacy_has_plan_feature(s.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Delivery management requires an eligible current plan'; END IF;
 IF coalesce(trim(_dropoff),'')='' THEN RAISE EXCEPTION 'Delivery address is required'; END IF;
 PERFORM public.validate_delivery_coordinates(_pickup_lat,_pickup_lng);
 PERFORM public.validate_delivery_coordinates(_dropoff_lat,_dropoff_lng);
 -- Branches have no coordinates: canonical address wins over caller snapshots.
 SELECT coalesce(nullif(trim(b.address),''),nullif(concat_ws(', ',nullif(trim(p.address),''),nullif(trim(p.city),'')),'')) INTO pickup FROM public.pharmacies p LEFT JOIN public.branches b ON b.id=s.branch_id AND b.pharmacy_id=p.id WHERE p.id=s.pharmacy_id;
 LOOP
  trk:=public.next_tracking_number(s.pharmacy_id);
  BEGIN
   INSERT INTO public.delivery_jobs(tracking_number,pharmacy_id,sale_id,pickup_branch_id,status,pickup_address,pickup_lat,pickup_lng,dropoff_address,dropoff_lat,dropoff_lng,recipient_name,recipient_phone,note,created_by)
   VALUES(trk,s.pharmacy_id,_sale,s.branch_id,'in_process',pickup,NULL,NULL,trim(_dropoff),_dropoff_lat,_dropoff_lng,nullif(trim(_recipient),''),nullif(trim(_phone),''),nullif(trim(_note),''),auth.uid()) RETURNING id INTO v;
   EXIT;
  EXCEPTION WHEN unique_violation THEN
   SELECT id INTO v FROM public.delivery_jobs WHERE sale_id=_sale AND status NOT IN ('delivered','cancelled','returned'); IF FOUND THEN RETURN v; END IF;
  END;
 END LOOP;
 INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,new_status,note) VALUES(v,'in_process',auth.uid(),'created','in_process','Sent from till');
 RETURN v;
END $function$
;
CREATE OR REPLACE FUNCTION public.delivery_exception(_job uuid, _action text, _reason text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE j public.delivery_jobs; target text; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF coalesce(trim(_reason),'')='' OR length(_reason)>500 THEN RAISE EXCEPTION 'Give an exception reason (max 500 characters)'; END IF; IF j.status IN ('delivered','cancelled','returned') THEN RAISE EXCEPTION 'Delivery already closed'; END IF; IF _action IN ('cancel','reassign') THEN IF NOT public.can_write_pharmacy(j.pharmacy_id,ARRAY['manager']::public.user_role[]) THEN RAISE EXCEPTION 'Only an authorized owner, manager or administrator may cancel or reassign'; END IF; IF _action='reassign' AND public.delivery_workflow_status(j.status) NOT IN ('in_process','pickup') THEN RAISE EXCEPTION 'Reassignment is only allowed before collection'; END IF; target:=CASE _action WHEN 'cancel' THEN 'cancelled' ELSE 'in_process' END; ELSE IF j.rider_id IS DISTINCT FROM auth.uid() OR NOT public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) OR NOT public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery') THEN RAISE EXCEPTION 'Only the assigned active rider may report delivery failure or return'; END IF; target:=CASE WHEN _action='failed' AND public.delivery_workflow_status(j.status) IN ('in_process','pickup','in_transit','arrived') THEN 'failed' WHEN _action='start_return' AND j.status='failed' THEN 'returning' WHEN _action='returned' AND j.status='returning' THEN 'returned' END; IF target IS NULL THEN RAISE EXCEPTION 'Invalid failure/return sequence'; END IF; END IF; UPDATE public.delivery_jobs SET status=target,exception_reason=trim(_reason),updated_at=now(),cancelled_at=CASE WHEN target='cancelled' THEN now() ELSE cancelled_at END,failed_at=CASE WHEN target='failed' THEN now() ELSE failed_at END,returned_at=CASE WHEN target='returned' THEN now() ELSE returned_at END,rider_id=CASE WHEN _action='reassign' THEN NULL ELSE rider_id END,assignment_state=CASE WHEN _action='reassign' THEN 'available' ELSE assignment_state END,accepted_at=CASE WHEN _action='reassign' THEN NULL ELSE accepted_at END,pickup_started_at=CASE WHEN _action='reassign' THEN NULL ELSE pickup_started_at END,pickup_arrived_at=CASE WHEN _action='reassign' THEN NULL ELSE pickup_arrived_at END WHERE id=_job; INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,note,previous_rider_id) VALUES(_job,target,auth.uid(),_action,j.status,target,trim(_reason),CASE WHEN _action='reassign' THEN j.rider_id END); END $function$
;
CREATE OR REPLACE FUNCTION public.add_delivery_note(_job uuid, _note text, _lat double precision, _lng double precision)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ DECLARE j public.delivery_jobs; BEGIN
 IF NOT public.can_manage_delivery(_job) THEN RAISE EXCEPTION 'Delivery access denied' USING ERRCODE='42501'; END IF;
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Sign in required'; END IF; SELECT * INTO j FROM public.delivery_jobs WHERE id=_job FOR UPDATE; IF NOT FOUND THEN RAISE EXCEPTION 'Delivery not found'; END IF; IF NOT coalesce(public.can_write_pharmacy(j.pharmacy_id,ARRAY['manager','pharmacist','cashier','inventory_manager']::public.user_role[]) OR (j.rider_id=auth.uid() AND public.is_active_delivery_rider(j.pharmacy_id,auth.uid()) AND public.pharmacy_has_plan_feature(j.pharmacy_id,'delivery')),false) THEN RAISE EXCEPTION 'You cannot add delivery notes'; END IF; IF coalesce(trim(_note),'')='' OR length(_note)>500 THEN RAISE EXCEPTION 'Write a short update (max 500 characters)'; END IF; PERFORM public.validate_delivery_coordinates(_lat,_lng); INSERT INTO public.delivery_job_events(job_id,status,actor_id,action,previous_status,new_status,lat,lng,note) VALUES(_job,'update',auth.uid(),'note',j.status,j.status,_lat,_lng,trim(_note)); END $function$
;
CREATE OR REPLACE FUNCTION public.close_shift(_pharmacy uuid, _action text, _counted numeric, _to_user uuid DEFAULT NULL::uuid, _note text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s public.employee_shifts; summ jsonb; expected numeric;
BEGIN
 PERFORM public.require_business_permission(_pharmacy,(SELECT branch_id FROM employee_shifts WHERE user_id=auth.uid() AND pharmacy_id=_pharmacy AND ended_at IS NULL LIMIT 1),'shifts.view',true);

  IF _action NOT IN ('end','transfer') THEN RAISE EXCEPTION 'Unknown close action'; END IF;
  IF _counted IS NULL OR _counted < 0 THEN RAISE EXCEPTION 'Enter the counted cash in the drawer'; END IF;
  SELECT * INTO s FROM public.employee_shifts WHERE user_id = auth.uid() AND pharmacy_id = _pharmacy AND ended_at IS NULL;
  IF s.id IS NULL THEN RAISE EXCEPTION 'No open shift'; END IF;
  PERFORM public.shift_action(_pharmacy, _action, NULL, NULL, _to_user, _note);
  summ := public.shift_close_summary(s.id);
  expected := COALESCE((summ->'by_method'->>'cash')::numeric, 0);
  UPDATE public.employee_shifts SET counted_cash = _counted, expected_cash = expected,
    cash_difference = _counted - expected, close_summary = summ WHERE id = s.id;
  RETURN summ || jsonb_build_object('expected_cash', expected, 'counted_cash', _counted, 'difference', _counted - expected);
END $function$
;
CREATE OR REPLACE FUNCTION public.shift_close_summary(_shift uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE s public.employee_shifts; e timestamptz; r jsonb;
BEGIN
 PERFORM public.require_business_permission((SELECT pharmacy_id FROM public.employee_shifts WHERE id=_shift),(SELECT branch_id FROM public.employee_shifts WHERE id=_shift),'shifts.view',false);
  SELECT * INTO s FROM public.employee_shifts WHERE id = _shift;
  IF s.id IS NULL THEN RAISE EXCEPTION 'Shift not found'; END IF;
  IF s.user_id <> auth.uid() AND NOT public.can_write_pharmacy(s.pharmacy_id, ARRAY['manager']::public.user_role[]) AND NOT public.is_platform_admin() THEN
    RAISE EXCEPTION 'Not allowed'; END IF;
  e := COALESCE(s.ended_at, now());
  SELECT jsonb_build_object(
    'sales', (SELECT count(*) FROM public.sales WHERE pharmacy_id = s.pharmacy_id AND branch_id IS NOT DISTINCT FROM s.branch_id AND cashier_id = s.user_id AND created_at BETWEEN s.started_at AND e),
    'revenue', (SELECT COALESCE(sum(total),0) FROM public.sales WHERE pharmacy_id = s.pharmacy_id AND branch_id IS NOT DISTINCT FROM s.branch_id AND cashier_id = s.user_id AND created_at BETWEEN s.started_at AND e),
    'by_method', COALESCE((SELECT jsonb_object_agg(m, amt) FROM (SELECT COALESCE(payment_method,'cash') m, sum(total) amt FROM public.sales WHERE pharmacy_id = s.pharmacy_id AND branch_id IS NOT DISTINCT FROM s.branch_id AND cashier_id = s.user_id AND created_at BETWEEN s.started_at AND e GROUP BY 1) x), '{}'::jsonb),
    'rx', (SELECT count(*) FROM public.prescriptions WHERE pharmacy_id = s.pharmacy_id AND dispensed_by = s.user_id AND dispensed_at BETWEEN s.started_at AND e),
    'stock', (SELECT count(*) FROM public.stock_movements WHERE pharmacy_id = s.pharmacy_id AND created_by = s.user_id AND created_at BETWEEN s.started_at AND e)
  ) INTO r;
  RETURN r;
END $function$
;
CREATE OR REPLACE FUNCTION public.set_staff_access(_pharmacy uuid, _membership uuid, _profile uuid, _branches uuid[], _organization boolean, _overrides jsonb, _active boolean)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE m pharmacy_memberships; r pharmacy_access_roles; b uuid; owner boolean;
BEGIN
 owner:=public.is_platform_admin() OR public.is_pharmacy_owner(_pharmacy);
 IF NOT public.has_business_permission(_pharmacy,NULL,'staff.roles',true) THEN RAISE EXCEPTION 'Staff access management denied'; END IF;
 SELECT * INTO m FROM pharmacy_memberships WHERE id=_membership AND pharmacy_id=_pharmacy FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Membership not found'; END IF;
 IF m.user_id=auth.uid() AND NOT owner THEN RAISE EXCEPTION 'You cannot change your own access'; END IF;
 SELECT * INTO r FROM pharmacy_access_roles WHERE id=_profile AND pharmacy_id=_pharmacy;
 IF NOT FOUND THEN RAISE EXCEPTION 'Profile must belong to this business'; END IF;
 IF NOT owner AND EXISTS(SELECT 1 FROM unnest(r.permissions) p WHERE NOT public.has_business_permission(_pharmacy,NULL,p)) THEN RAISE EXCEPTION 'You cannot grant permissions you do not hold'; END IF;
 FOREACH b IN ARRAY coalesce(_branches,'{}') LOOP
  IF NOT coalesce(public.can_access_branch(_pharmacy,b),false) THEN RAISE EXCEPTION 'Branch delegation denied'; END IF;
 END LOOP;
 IF NOT owner THEN
 IF coalesce(cardinality(_branches),0)=0 AND NOT coalesce(public.can_access_branch(_pharmacy,NULL),false) THEN RAISE EXCEPTION 'All-branch delegation denied'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_each(coalesce(_overrides,'{}')) ov CROSS JOIN LATERAL jsonb_array_elements_text(ov.value) p WHERE NOT public.has_business_permission(_pharmacy,ov.key::uuid,p)) THEN RAISE EXCEPTION 'Cannot grant broader branch permissions'; END IF;
 END IF;
 UPDATE pharmacy_memberships SET access_role_id=_profile,role=r.legacy_role,branch_ids=coalesce(_branches,'{}'),branch_id=CASE WHEN cardinality(_branches)=1 THEN _branches[1] ELSE NULL END,organization_access=coalesce(_organization,false),branch_permissions=coalesce(_overrides,'{}'),is_active=_active,employment_status=CASE WHEN _active THEN 'active' ELSE 'inactive' END WHERE id=m.id;
END $function$
;
CREATE FUNCTION public.can_receive_business_report(_pharmacy uuid,_recipient uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$
 SELECT EXISTS(SELECT 1 FROM pharmacies WHERE id=_pharmacy AND owner_id=_recipient) OR EXISTS(SELECT 1 FROM pharmacy_memberships m JOIN pharmacy_access_roles r ON r.id=m.access_role_id AND r.pharmacy_id=m.pharmacy_id WHERE m.pharmacy_id=_pharmacy AND m.user_id=_recipient AND m.is_active AND coalesce(m.employment_status,'active')<>'inactive' AND m.organization_access AND coalesce(cardinality(m.branch_ids),0)=0 AND m.branch_id IS NULL AND r.permissions @> ARRAY['reports.finance','reports.organization']);
$$;
REVOKE ALL ON FUNCTION public.can_receive_business_report(uuid,uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.can_receive_business_report(uuid,uuid) TO service_role;
REVOKE ALL ON FUNCTION public.notify_user(uuid,uuid,text,text,text,text),public.create_registration(uuid,jsonb),public.platform_demand_trends_internal(uuid),public.next_tracking_number(uuid) FROM PUBLIC,anon,authenticated;
CREATE POLICY shift_permission ON public.employee_shifts AS RESTRICTIVE FOR SELECT TO authenticated USING(has_business_permission(pharmacy_id,branch_id,'shifts.view'));
NOTIFY pgrst,'reload schema';
