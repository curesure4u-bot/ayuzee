-- LOCAL forward account projection and independently authorized staff invitations.
-- Depends on professional-access and suspension-consistency. No hosted promotion.
BEGIN;
CREATE TABLE ayuzee_identity.staff_invitations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),recipient uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 role text NOT NULL CHECK(role IN('admin','super_admin','product_admin','blog_admin','content_admin','orders_admin','accounts_admin','doctor_admin','ayush_admin','support_admin')),
 issuer uuid REFERENCES auth.users(id) ON DELETE SET NULL,request_key uuid NOT NULL UNIQUE,request_body jsonb NOT NULL,
 expires_at timestamptz NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN('pending','accepted','active','revoked')),
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 1000),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),accepted_at timestamptz,accepted_session uuid
);
CREATE TABLE ayuzee_identity.staff_assignments(
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,role text NOT NULL,
 invitation_id uuid NOT NULL REFERENCES ayuzee_identity.staff_invitations(id),active boolean NOT NULL,
 expires_at timestamptz NOT NULL,PRIMARY KEY(user_id,role)
);
CREATE TABLE ayuzee_identity.staff_audit(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),invitation_id uuid NOT NULL REFERENCES ayuzee_identity.staff_invitations(id),actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,action text NOT NULL,reason text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
ALTER TABLE ayuzee_identity.staff_invitations ENABLE ROW LEVEL SECURITY;
ALTER TABLE ayuzee_identity.staff_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE ayuzee_identity.staff_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ayuzee_identity.staff_invitations,ayuzee_identity.staff_assignments,ayuzee_identity.staff_audit FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX staff_invitation_recipient ON ayuzee_identity.staff_invitations(recipient,created_at DESC,id);
CREATE FUNCTION ayuzee_identity.effective_roles(p_user uuid) RETURNS text[] LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT COALESCE(array_agg(DISTINCT r.role::text ORDER BY r.role::text),'{}'::text[])
 FROM public.user_roles r WHERE r.user_id=p_user
 AND r.role::text IN('patient','doctor','student','therapist','provider','venue_owner','manufacturer','admin','super_admin','product_admin','blog_admin','content_admin','orders_admin','accounts_admin','doctor_admin','ayush_admin','support_admin')
 AND NOT EXISTS(SELECT 1 FROM ayuzee_identity.staff_assignments s WHERE s.user_id=p_user AND s.role=r.role::text AND(NOT s.active OR s.expires_at<=clock_timestamp()))
 AND CASE WHEN r.role::text='doctor' THEN NOT ayuzee_identity.professional_suspended(p_user) AND(
  EXISTS(SELECT 1 FROM ayuzee_identity.applications a WHERE a.user_id=p_user AND a.category='doctor' AND a.status='approved')
  OR NOT EXISTS(SELECT 1 FROM ayuzee_identity.applications a WHERE a.user_id=p_user AND a.category='doctor') AND EXISTS(SELECT 1 FROM public.doctors d WHERE d.user_id=p_user AND d.is_approved IS TRUE AND d.is_suspended IS NOT TRUE))
 WHEN r.role::text IN('student','therapist','provider','venue_owner','manufacturer') THEN EXISTS(SELECT 1 FROM ayuzee_identity.applications a WHERE a.user_id=p_user AND a.category=r.role::text AND a.status='approved')
 ELSE true END
$$;
REVOKE ALL ON FUNCTION ayuzee_identity.effective_roles(uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION ayuzee_identity.account_projection() RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT ayuzee_identity.live_actor() THEN RAISE EXCEPTION 'Current confirmed session required' USING ERRCODE='42501';END IF;
 RETURN jsonb_build_object('user_id',auth.uid(),'roles',ayuzee_identity.effective_roles(auth.uid()));
END $$;
REVOKE ALL ON FUNCTION ayuzee_identity.account_projection() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_identity.account_projection() TO authenticated;
CREATE FUNCTION public.account_effective_roles() RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT ayuzee_identity.account_projection() $$;
REVOKE ALL ON FUNCTION public.account_effective_roles() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.account_effective_roles() TO authenticated;
CREATE FUNCTION ayuzee_identity.staff_issuer(p_user uuid,p_session uuid) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.users u JOIN auth.sessions s ON s.user_id=u.id WHERE u.id=p_user AND s.id=p_session AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL AND(s.not_after IS NULL OR s.not_after>clock_timestamp()))
 AND 'super_admin'=ANY(ayuzee_identity.effective_roles(p_user)) AND ayuzee_identity.second_factor(p_user,p_session)
$$;
REVOKE ALL ON FUNCTION ayuzee_identity.staff_issuer(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION ayuzee_identity.staff_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE invitation ayuzee_identity.staff_invitations;actor uuid;sid uuid;affected boolean;
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted staff service required' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>4000 THEN RAISE EXCEPTION 'Invalid staff payload' USING ERRCODE='22023';END IF;
 actor:=(p_payload->>'issuer_id')::uuid;sid:=(p_payload->>'issuer_session_id')::uuid;
 PERFORM 1 FROM auth.users WHERE id=actor FOR SHARE;
 PERFORM 1 FROM auth.sessions WHERE id=sid AND user_id=actor FOR SHARE;
 PERFORM 1 FROM auth.mfa_factors WHERE user_id=actor FOR SHARE;
 PERFORM 1 FROM public.user_roles WHERE user_id=actor FOR SHARE;
 PERFORM 1 FROM ayuzee_identity.staff_assignments WHERE user_id=actor FOR SHARE;
 IF NOT ayuzee_identity.staff_issuer(actor,sid) THEN RAISE EXCEPTION 'Independent current MFA platform issuer required' USING ERRCODE='42501';END IF;
 IF p_action='invite' THEN
  IF p_payload-ARRAY['issuer_id','issuer_session_id','recipient','role','expires_at','reason','request_key']<>'{}'::jsonb OR length(trim(p_payload->>'reason')) NOT BETWEEN 10 AND 1000 OR p_payload->>'reason' IS NULL OR (p_payload->>'recipient')::uuid=actor OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=(p_payload->>'recipient')::uuid AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Valid independent staff invitation required' USING ERRCODE='22023';END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('staff-invite:'||(p_payload->>'request_key'),0));
  SELECT * INTO invitation FROM ayuzee_identity.staff_invitations WHERE request_key=(p_payload->>'request_key')::uuid;
  IF FOUND THEN IF invitation.request_body IS DISTINCT FROM p_payload THEN RAISE EXCEPTION 'Staff retry changed' USING ERRCODE='P5602';END IF;RETURN jsonb_build_object('id',invitation.id,'status',invitation.status);END IF;
  IF (p_payload->>'expires_at')::timestamptz<=clock_timestamp() OR (p_payload->>'expires_at')::timestamptz>clock_timestamp()+interval '90 days' OR p_payload->>'expires_at' IS NULL THEN RAISE EXCEPTION 'Bounded expiry required' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_identity.staff_invitations(recipient,role,issuer,request_key,request_body,expires_at,reason) VALUES((p_payload->>'recipient')::uuid,p_payload->>'role',actor,(p_payload->>'request_key')::uuid,p_payload,(p_payload->>'expires_at')::timestamptz,trim(p_payload->>'reason')) RETURNING * INTO invitation;
  INSERT INTO ayuzee_identity.staff_audit(invitation_id,actor_id,action,reason) VALUES(invitation.id,actor,'invite',invitation.reason);
 ELSIF p_action='activate' THEN
  IF p_payload-ARRAY['issuer_id','issuer_session_id','id','reason']<>'{}'::jsonb OR length(trim(p_payload->>'reason')) NOT BETWEEN 10 AND 1000 OR p_payload->>'reason' IS NULL THEN RAISE EXCEPTION 'Reasoned activation required' USING ERRCODE='22023';END IF;
  SELECT * INTO invitation FROM ayuzee_identity.staff_invitations WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR invitation.status NOT IN('accepted','active') OR invitation.expires_at<=clock_timestamp() OR invitation.recipient=actor THEN RAISE EXCEPTION 'Independent current accepted invitation required' USING ERRCODE='42501';END IF;
  PERFORM 1 FROM auth.sessions WHERE id=invitation.accepted_session AND user_id=invitation.recipient FOR SHARE;
  PERFORM 1 FROM auth.mfa_factors WHERE user_id=invitation.recipient FOR SHARE;
  IF NOT ayuzee_identity.second_factor(invitation.recipient,invitation.accepted_session) OR NOT EXISTS(SELECT 1 FROM auth.users WHERE id=invitation.recipient AND deleted_at IS NULL AND email_confirmed_at IS NOT NULL) THEN RAISE EXCEPTION 'Recipient acceptance session expired or revoked' USING ERRCODE='42501';END IF;
  IF invitation.status='active' THEN RETURN jsonb_build_object('id',invitation.id,'status',invitation.status);END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('staff-role:'||invitation.recipient||':'||invitation.role,0));
  IF invitation.role=ANY(ayuzee_identity.effective_roles(invitation.recipient)) THEN RAISE EXCEPTION 'Existing role requires reconciliation' USING ERRCODE='42501';END IF;
  INSERT INTO ayuzee_identity.staff_assignments(user_id,role,invitation_id,active,expires_at) VALUES(invitation.recipient,invitation.role,invitation.id,true,invitation.expires_at) ON CONFLICT(user_id,role) DO UPDATE SET invitation_id=EXCLUDED.invitation_id,active=true,expires_at=EXCLUDED.expires_at;
  UPDATE ayuzee_identity.staff_invitations SET status='active' WHERE id=invitation.id RETURNING * INTO invitation;
  INSERT INTO ayuzee_identity.staff_audit(invitation_id,actor_id,action,reason) VALUES(invitation.id,actor,'activate',trim(p_payload->>'reason'));
  RETURN jsonb_build_object('id',invitation.id,'status',invitation.status,'role_change','grant','user_id',invitation.recipient,'role',invitation.role);
 ELSIF p_action='revoke' THEN
  IF p_payload-ARRAY['issuer_id','issuer_session_id','id','reason']<>'{}'::jsonb OR length(trim(p_payload->>'reason')) NOT BETWEEN 10 AND 1000 OR p_payload->>'reason' IS NULL THEN RAISE EXCEPTION 'Reasoned revocation required' USING ERRCODE='22023';END IF;
  SELECT * INTO invitation FROM ayuzee_identity.staff_invitations WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
  IF NOT FOUND OR invitation.recipient=actor THEN RAISE EXCEPTION 'Independent invitation required' USING ERRCODE='42501';END IF;
  IF invitation.status='revoked' THEN RETURN jsonb_build_object('id',invitation.id,'status',invitation.status);END IF;
  UPDATE ayuzee_identity.staff_invitations SET status='revoked' WHERE id=invitation.id RETURNING * INTO invitation;
  UPDATE ayuzee_identity.staff_assignments SET active=false WHERE user_id=invitation.recipient AND role=invitation.role AND invitation_id=invitation.id;
  -- Only the assignment created by this invitation can be removed.
  affected:=FOUND;
  INSERT INTO ayuzee_identity.staff_audit(invitation_id,actor_id,action,reason) VALUES(invitation.id,actor,'revoke',trim(p_payload->>'reason'));
  IF affected THEN
   RETURN jsonb_build_object('id',invitation.id,'status',invitation.status,'role_change','revoke','user_id',invitation.recipient,'role',invitation.role);
  END IF;
 ELSE RAISE EXCEPTION 'Unsupported staff action' USING ERRCODE='22023';END IF;
 RETURN jsonb_build_object('id',invitation.id,'status',invitation.status);
END $$;
REVOKE ALL ON FUNCTION ayuzee_identity.staff_worker(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_identity.staff_worker(text,jsonb) TO service_role;
CREATE FUNCTION public.account_staff_worker(p_action text,p_payload jsonb)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE result jsonb;
BEGIN
 result:=ayuzee_identity.staff_worker(p_action,p_payload);
 -- Role writes execute under the real service principal and the existing role trigger.
 IF result->>'role_change'='grant' THEN
  INSERT INTO public.user_roles(user_id,role)
  VALUES((result->>'user_id')::uuid,(result->>'role')::public.app_role)
  ON CONFLICT(user_id,role) DO NOTHING;
 ELSIF result->>'role_change'='revoke' THEN
  DELETE FROM public.user_roles
  WHERE user_id=(result->>'user_id')::uuid AND role::text=result->>'role';
 END IF;
 RETURN jsonb_build_object('id',result->>'id','status',result->>'status');
END $$;
REVOKE ALL ON FUNCTION public.account_staff_worker(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.account_staff_worker(text,jsonb) TO service_role;
CREATE FUNCTION ayuzee_identity.accept_staff(p_id uuid) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE invitation ayuzee_identity.staff_invitations;
BEGIN
 IF NOT ayuzee_identity.live_actor() OR NOT ayuzee_identity.second_factor(auth.uid(),(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid) THEN RAISE EXCEPTION 'Current confirmed MFA session required' USING ERRCODE='42501';END IF;
 SELECT * INTO invitation FROM ayuzee_identity.staff_invitations WHERE id=p_id AND recipient=auth.uid() FOR UPDATE;
 IF NOT FOUND OR invitation.status='revoked' OR invitation.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'Current own invitation required' USING ERRCODE='42501';END IF;
 IF invitation.status IN('accepted','active') THEN RETURN jsonb_build_object('id',invitation.id,'status',invitation.status);END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('staff-role:'||auth.uid()||':'||invitation.role,0));
 IF invitation.role=ANY(ayuzee_identity.effective_roles(auth.uid())) THEN RAISE EXCEPTION 'Existing role requires independent reconciliation' USING ERRCODE='42501';END IF;
 UPDATE ayuzee_identity.staff_invitations SET status='accepted',accepted_at=clock_timestamp(),accepted_session=(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid WHERE id=p_id RETURNING * INTO invitation;
 INSERT INTO ayuzee_identity.staff_audit(invitation_id,actor_id,action,reason) VALUES(invitation.id,auth.uid(),'accept','Recipient accepted reviewed staff assignment with current MFA.');
 RETURN jsonb_build_object('id',invitation.id,'status',invitation.status);
END $$;
REVOKE ALL ON FUNCTION ayuzee_identity.accept_staff(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_identity.accept_staff(uuid) TO authenticated;
CREATE FUNCTION public.account_accept_staff(p_id uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT ayuzee_identity.accept_staff(p_id) $$;
REVOKE ALL ON FUNCTION public.account_accept_staff(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.account_accept_staff(uuid) TO authenticated;
COMMIT;
