-- Forward-only LOCAL candidate after professional/access authority install.
-- Existing installed candidates remain immutable; no data or grants imported.
BEGIN;
CREATE TABLE ayuzee_authority.credential_checks(user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,role text NOT NULL,verified boolean NOT NULL,reference_sha256 text NOT NULL CHECK(reference_sha256~'^[a-f0-9]{64}$'),expires_at timestamptz NOT NULL,PRIMARY KEY(user_id,role),CHECK(role IN('branch_doctor','franchise_doctor','camp_doctor','therapist','pharmacist','lab_tech','nurse')));
ALTER TABLE ayuzee_authority.credential_checks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ayuzee_authority.credential_checks FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION ayuzee_authority.credential_valid(p_user uuid,p_role text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT CASE
 WHEN p_role NOT IN('branch_doctor','franchise_doctor','camp_doctor','therapist','pharmacist','lab_tech','nurse') THEN true
 WHEN EXISTS(SELECT 1 FROM ayuzee_identity.applications a WHERE a.user_id=p_user AND a.category=CASE WHEN p_role IN('branch_doctor','franchise_doctor','camp_doctor') THEN 'doctor' ELSE p_role END AND a.status<>'approved') THEN false
 ELSE EXISTS(SELECT 1 FROM ayuzee_identity.applications a JOIN public.user_roles r ON r.user_id=a.user_id AND r.role::text=a.category WHERE a.user_id=p_user AND a.status='approved' AND a.category=CASE WHEN p_role IN('branch_doctor','franchise_doctor','camp_doctor') THEN 'doctor' ELSE p_role END) OR EXISTS(SELECT 1 FROM ayuzee_authority.credential_checks c WHERE c.user_id=p_user AND c.role=p_role AND c.verified AND c.expires_at>clock_timestamp()) OR(p_role IN('branch_doctor','franchise_doctor','camp_doctor') AND EXISTS(SELECT 1 FROM public.doctors d JOIN public.user_roles r ON r.user_id=d.user_id AND r.role::text='doctor' WHERE d.user_id=p_user AND d.is_approved IS TRUE AND d.is_suspended IS NOT TRUE)) END
$$;
CREATE OR REPLACE FUNCTION ayuzee_authority.allowed(p_membership uuid,p_resource uuid,p_operation text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT ayuzee_identity.live_actor() AND EXISTS(
 SELECT 1 FROM ayuzee_authority.memberships m
 JOIN ayuzee_authority.resources t ON t.id=p_resource AND t.organization_id=m.organization_id AND t.branch_id=m.branch_id
 JOIN ayuzee_authority.organizations o ON o.id=m.organization_id JOIN ayuzee_authority.branches b ON b.id=m.branch_id AND b.organization_id=m.organization_id
 JOIN ayuzee_authority.role_operations p ON p.role=m.role AND p.module=t.module AND p.operation=p_operation
 WHERE m.id=p_membership AND m.user_id=auth.uid() AND m.status='active' AND m.expires_at>clock_timestamp() AND t.active AND o.active AND b.active
 AND t.module=ANY(m.modules)
 AND ayuzee_authority.credential_valid(m.user_id,m.role)
 AND(t.module NOT IN('clinical','therapy','nursing') OR EXISTS(SELECT 1 FROM ayuzee_authority.assignments a WHERE a.resource_id=t.id AND a.membership_id=m.id AND a.active AND a.expires_at>clock_timestamp()))
 AND(p_operation NOT IN('sign','dispense','verify','export','invite','revoke') OR COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'aal','aal1')='aal2' AND ayuzee_identity.second_factor(auth.uid(),(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid))
 )
$$;
CREATE FUNCTION ayuzee_authority.operator(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE target uuid:=(p_payload->>'id')::uuid;v_reason text:=trim(p_payload->>'reason');
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted scope operator required' USING ERRCODE='42501';END IF;
 IF p_action NOT IN('credential','delegation') THEN RETURN ayuzee_authority.worker(p_action,p_payload);END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>4000 OR v_reason IS NULL OR length(v_reason) NOT BETWEEN 10 AND 1000 OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid authority command' USING ERRCODE='22023';END IF;
 IF p_action='credential' THEN
  IF p_payload-ARRAY['user_id','role','reference_sha256','expires_at','active','reason']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid credential fields' USING ERRCODE='22023';END IF;
  target:=(p_payload->>'user_id')::uuid;
  INSERT INTO ayuzee_authority.credential_checks(user_id,role,verified,reference_sha256,expires_at) VALUES(target,p_payload->>'role',(p_payload->>'active')::boolean,p_payload->>'reference_sha256',(p_payload->>'expires_at')::timestamptz) ON CONFLICT(user_id,role) DO UPDATE SET verified=EXCLUDED.verified,reference_sha256=EXCLUDED.reference_sha256,expires_at=EXCLUDED.expires_at;
 ELSE
  IF p_payload-ARRAY['id','user_id','workspace','organization_id','branch_id','module','operations','expires_at','active','reason']<>'{}'::jsonb OR target IS NULL OR jsonb_typeof(p_payload->'operations') IS DISTINCT FROM 'array' OR jsonb_array_length(p_payload->'operations') NOT BETWEEN 1 AND 4 THEN RAISE EXCEPTION 'Invalid delegation fields' USING ERRCODE='22023';END IF;
  IF NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(p_payload->>'user_id')::uuid AND role::text=p_payload->>'workspace') THEN RAISE EXCEPTION 'Matching global grant required' USING ERRCODE='42501';END IF;
  IF EXISTS(SELECT 1 FROM ayuzee_authority.delegations WHERE id=target AND(user_id<>(p_payload->>'user_id')::uuid OR organization_id<>(p_payload->>'organization_id')::uuid OR branch_id<>(p_payload->>'branch_id')::uuid OR workspace<>p_payload->>'workspace' OR module<>p_payload->>'module')) THEN RAISE EXCEPTION 'Delegation identity is immutable' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_authority.delegations(id,user_id,workspace,organization_id,branch_id,module,operations,active,expires_at) VALUES(target,(p_payload->>'user_id')::uuid,p_payload->>'workspace',(p_payload->>'organization_id')::uuid,(p_payload->>'branch_id')::uuid,p_payload->>'module',ARRAY(SELECT jsonb_array_elements_text(p_payload->'operations')),(p_payload->>'active')::boolean,(p_payload->>'expires_at')::timestamptz) ON CONFLICT(id) DO UPDATE SET operations=EXCLUDED.operations,active=EXCLUDED.active,expires_at=EXCLUDED.expires_at;
 END IF;
 INSERT INTO ayuzee_authority.audit(action,target_id,reason) VALUES(p_action,target,v_reason);
 RETURN jsonb_build_object('saved',true);
END $$;
CREATE OR REPLACE FUNCTION public.account_authority_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_authority.operator(p_action,p_payload)$$;
CREATE FUNCTION ayuzee_authority.assert_delegated(p_workspace text,p_resource uuid,p_operation text) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 -- The actor cannot lock private delegation rows; the narrow definer below does.
 PERFORM ayuzee_authority.lock_delegation(p_workspace,p_resource,p_operation);
END $$;
CREATE FUNCTION ayuzee_authority.lock_delegation(p_workspace text,p_resource uuid,p_operation text) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM ayuzee_authority.resources WHERE id=p_resource FOR UPDATE;
 PERFORM 1 FROM ayuzee_authority.delegations WHERE user_id=auth.uid() AND workspace=p_workspace FOR SHARE;
 PERFORM 1 FROM ayuzee_authority.organizations o JOIN ayuzee_authority.resources r ON r.organization_id=o.id WHERE r.id=p_resource FOR SHARE OF o;
 PERFORM 1 FROM ayuzee_authority.branches b JOIN ayuzee_authority.resources r ON r.branch_id=b.id WHERE r.id=p_resource FOR SHARE OF b;
 IF NOT COALESCE(ayuzee_authority.delegated(p_workspace,p_resource,p_operation),false) THEN RAISE EXCEPTION 'Delegated operation not permitted' USING ERRCODE='42501';END IF;
END $$;
-- assert_operation needs these locks too; make it a narrow private definer so
-- command callers are not granted raw private scope-table privileges.
CREATE OR REPLACE FUNCTION ayuzee_authority.assert_operation(p_membership uuid,p_resource uuid,p_operation text) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM ayuzee_authority.resources WHERE id=p_resource FOR UPDATE;
 PERFORM 1 FROM ayuzee_authority.memberships WHERE id=p_membership FOR SHARE;
 PERFORM 1 FROM ayuzee_authority.organizations o JOIN ayuzee_authority.resources r ON r.organization_id=o.id WHERE r.id=p_resource FOR SHARE OF o;
 PERFORM 1 FROM ayuzee_authority.branches b JOIN ayuzee_authority.resources r ON r.branch_id=b.id WHERE r.id=p_resource FOR SHARE OF b;
 PERFORM 1 FROM ayuzee_authority.assignments WHERE membership_id=p_membership AND resource_id=p_resource FOR SHARE;
 PERFORM 1 FROM ayuzee_authority.credential_checks WHERE user_id=auth.uid() FOR SHARE;
 PERFORM 1 FROM ayuzee_identity.applications WHERE user_id=auth.uid() FOR SHARE;
 IF NOT ayuzee_authority.allowed(p_membership,p_resource,p_operation) THEN RAISE EXCEPTION 'Operation not permitted' USING ERRCODE='42501';END IF;END $$;

REVOKE ALL ON FUNCTION ayuzee_authority.credential_valid(uuid,text),ayuzee_authority.operator(text,jsonb),ayuzee_authority.assert_delegated(text,uuid,text),ayuzee_authority.lock_delegation(text,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_authority.operator(text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION ayuzee_authority.assert_delegated(text,uuid,text),ayuzee_authority.lock_delegation(text,uuid,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
