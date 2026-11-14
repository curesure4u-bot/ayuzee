-- LOCAL-ONLY scoped authority adapter. This does not implement HMS business mutations.
-- Domain commands must call assert_operation inside their own locked transaction.
BEGIN;
CREATE SCHEMA ayuzee_authority;
REVOKE ALL ON SCHEMA ayuzee_authority FROM PUBLIC;
GRANT USAGE ON SCHEMA ayuzee_authority TO authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA ayuzee_authority REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
CREATE TABLE ayuzee_authority.organizations(id uuid PRIMARY KEY,active boolean NOT NULL DEFAULT true);
CREATE TABLE ayuzee_authority.branches(id uuid PRIMARY KEY,organization_id uuid NOT NULL REFERENCES ayuzee_authority.organizations(id),active boolean NOT NULL DEFAULT true,UNIQUE(id,organization_id));
CREATE TABLE ayuzee_authority.memberships(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 organization_id uuid NOT NULL,branch_id uuid NOT NULL,role text NOT NULL,modules text[] NOT NULL,
 CHECK(cardinality(modules) BETWEEN 1 AND 20),
 status text NOT NULL CHECK(status IN('active','pending','suspended','revoked')),expires_at timestamptz NOT NULL,
 FOREIGN KEY(branch_id,organization_id) REFERENCES ayuzee_authority.branches(id,organization_id),
 CHECK(role IN('owner','branch_admin','branch_doctor','franchise_doctor','camp_doctor','therapist','pharmacist','lab_tech','receptionist','nurse','venue_partner','service_provider'))
);
CREATE INDEX authority_memberships_actor ON ayuzee_authority.memberships(user_id,organization_id,branch_id);
CREATE TABLE ayuzee_authority.resources(id uuid PRIMARY KEY,organization_id uuid NOT NULL,branch_id uuid NOT NULL,module text NOT NULL,active boolean NOT NULL DEFAULT true,FOREIGN KEY(branch_id,organization_id) REFERENCES ayuzee_authority.branches(id,organization_id),CHECK(module IN('administration','reports','clinical','schedule','therapy','pharmacy','laboratory','registration','nursing','venues','services','finance')));
CREATE TABLE ayuzee_authority.assignments(resource_id uuid REFERENCES ayuzee_authority.resources(id) ON DELETE CASCADE,membership_id uuid REFERENCES ayuzee_authority.memberships(id) ON DELETE CASCADE,expires_at timestamptz NOT NULL,active boolean NOT NULL DEFAULT true,PRIMARY KEY(resource_id,membership_id));
CREATE TABLE ayuzee_authority.role_operations(role text,module text,operation text,PRIMARY KEY(role,module,operation));
INSERT INTO ayuzee_authority.role_operations SELECT role,module,op FROM(VALUES
 ('owner','administration',ARRAY['read','invite','revoke']),('owner','reports',ARRAY['read','export']),
 ('branch_admin','administration',ARRAY['read','invite','revoke']),('branch_admin','reports',ARRAY['read','export']),
 ('branch_doctor','clinical',ARRAY['read','write','sign']),('branch_doctor','schedule',ARRAY['read','write']),
 ('franchise_doctor','clinical',ARRAY['read','write','sign']),('franchise_doctor','schedule',ARRAY['read','write']),
 ('camp_doctor','clinical',ARRAY['read','write','sign']),('camp_doctor','schedule',ARRAY['read','write']),
 ('therapist','therapy',ARRAY['read','write']),('therapist','schedule',ARRAY['read','write']),
 ('pharmacist','pharmacy',ARRAY['read','write','dispense']),('lab_tech','laboratory',ARRAY['read','write','verify']),
 ('receptionist','registration',ARRAY['read','write']),('receptionist','schedule',ARRAY['read','write']),
 ('nurse','nursing',ARRAY['read','write']),('venue_partner','venues',ARRAY['read','write']),('service_provider','services',ARRAY['read','write'])
)r(role,module,ops) CROSS JOIN LATERAL unnest(ops) op;
CREATE TABLE ayuzee_authority.delegations(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,workspace text NOT NULL,
 organization_id uuid NOT NULL,branch_id uuid NOT NULL,module text NOT NULL,operations text[] NOT NULL,active boolean NOT NULL DEFAULT true,expires_at timestamptz NOT NULL,
 FOREIGN KEY(branch_id,organization_id) REFERENCES ayuzee_authority.branches(id,organization_id),
 CHECK((workspace='accounts_admin' AND module='finance' AND operations<@ARRAY['read','approve','settle','export']) OR(workspace='orders_admin' AND module='services' AND operations<@ARRAY['read','write','approve','export']))
);
CREATE INDEX authority_delegations_actor ON ayuzee_authority.delegations(user_id,workspace,organization_id,branch_id);
CREATE FUNCTION ayuzee_authority.allowed(p_membership uuid,p_resource uuid,p_operation text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT ayuzee_identity.live_actor() AND EXISTS(
 SELECT 1 FROM ayuzee_authority.memberships m
 JOIN ayuzee_authority.resources t ON t.id=p_resource AND t.organization_id=m.organization_id AND t.branch_id=m.branch_id
 JOIN ayuzee_authority.organizations o ON o.id=m.organization_id JOIN ayuzee_authority.branches b ON b.id=m.branch_id AND b.organization_id=m.organization_id
 JOIN ayuzee_authority.role_operations p ON p.role=m.role AND p.module=t.module AND p.operation=p_operation
 WHERE m.id=p_membership AND m.user_id=auth.uid() AND m.status='active' AND m.expires_at>clock_timestamp() AND t.active AND o.active AND b.active
 AND t.module=ANY(m.modules)
 AND(t.module NOT IN('clinical','therapy','nursing') OR EXISTS(SELECT 1 FROM ayuzee_authority.assignments a WHERE a.resource_id=t.id AND a.membership_id=m.id AND a.active AND a.expires_at>clock_timestamp()))
 AND(p_operation NOT IN('sign','dispense','verify','export','invite','revoke') OR COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'aal','aal1')='aal2' AND ayuzee_identity.second_factor(auth.uid(),(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid))
 )
$$;
CREATE FUNCTION ayuzee_authority.delegated(p_workspace text,p_resource uuid,p_operation text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT ayuzee_identity.live_actor() AND COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'aal','aal1')='aal2' AND ayuzee_identity.second_factor(auth.uid(),(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid) AND EXISTS(
 SELECT 1 FROM ayuzee_authority.delegations d JOIN public.user_roles r ON r.user_id=d.user_id AND r.role::text=d.workspace
 JOIN ayuzee_authority.resources t ON t.id=p_resource AND t.organization_id=d.organization_id AND t.branch_id=d.branch_id AND t.module=d.module
 JOIN ayuzee_authority.organizations o ON o.id=d.organization_id JOIN ayuzee_authority.branches b ON b.id=d.branch_id AND b.organization_id=d.organization_id
 WHERE d.user_id=auth.uid() AND d.workspace=p_workspace AND d.active AND d.expires_at>clock_timestamp() AND p_operation=ANY(d.operations) AND t.active AND o.active AND b.active)
$$;
CREATE FUNCTION ayuzee_authority.assert_operation(p_membership uuid,p_resource uuid,p_operation text) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM ayuzee_authority.resources WHERE id=p_resource FOR UPDATE;
 PERFORM 1 FROM ayuzee_authority.memberships WHERE id=p_membership FOR SHARE;
 PERFORM 1 FROM ayuzee_authority.organizations o JOIN ayuzee_authority.resources r ON r.organization_id=o.id WHERE r.id=p_resource FOR SHARE OF o;
 PERFORM 1 FROM ayuzee_authority.branches b JOIN ayuzee_authority.resources r ON r.branch_id=b.id WHERE r.id=p_resource FOR SHARE OF b;
 PERFORM 1 FROM ayuzee_authority.assignments WHERE membership_id=p_membership AND resource_id=p_resource FOR SHARE;
 IF NOT ayuzee_authority.allowed(p_membership,p_resource,p_operation) THEN RAISE EXCEPTION 'Operation not permitted' USING ERRCODE='42501';END IF;END $$;
CREATE FUNCTION ayuzee_authority.api(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT ayuzee_identity.live_actor() THEN RAISE EXCEPTION 'Membership access denied' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>1000 THEN RAISE EXCEPTION 'Invalid scope request' USING ERRCODE='22023';END IF;
 IF p_action='memberships' THEN
  IF p_payload-ARRAY['after']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid membership fields' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('memberships',COALESCE((SELECT jsonb_agg(jsonb_build_object('id',m.id,'organization_id',m.organization_id,'branch_id',m.branch_id,'role',m.role,'modules',m.modules,'expires_at',m.expires_at) ORDER BY m.id) FROM(SELECT m.* FROM ayuzee_authority.memberships m JOIN ayuzee_authority.organizations o ON o.id=m.organization_id JOIN ayuzee_authority.branches b ON b.id=m.branch_id AND b.organization_id=m.organization_id WHERE m.user_id=auth.uid() AND m.status='active' AND m.expires_at>clock_timestamp() AND b.active AND o.active AND(p_payload->>'after' IS NULL OR m.id>(p_payload->>'after')::uuid) ORDER BY m.id LIMIT 100)m),'[]'::jsonb));
 ELSIF p_action='probe' THEN
  IF p_payload-ARRAY['membership_id','resource_id','operation']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid scope fields' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('allowed',COALESCE(ayuzee_authority.allowed((p_payload->>'membership_id')::uuid,(p_payload->>'resource_id')::uuid,p_payload->>'operation'),false));
 ELSIF p_action='delegated_probe' THEN
  IF p_payload-ARRAY['workspace','resource_id','operation']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid delegation fields' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('allowed',COALESCE(ayuzee_authority.delegated(p_payload->>'workspace',(p_payload->>'resource_id')::uuid,p_payload->>'operation'),false));
 ELSE RAISE EXCEPTION 'Unsupported scope action' USING ERRCODE='22023';END IF;
END $$;
CREATE TABLE ayuzee_authority.audit(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),action text NOT NULL,target_id uuid NOT NULL,reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 1000),principal text NOT NULL DEFAULT 'trusted-service',created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE FUNCTION ayuzee_authority.worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE target uuid:=(p_payload->>'id')::uuid;v_reason text:=trim(p_payload->>'reason');v_role text;v_modules text[];
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted scope operator required' USING ERRCODE='42501';END IF;
 IF target IS NULL OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>4000 OR v_reason IS NULL OR length(v_reason) NOT BETWEEN 10 AND 1000 THEN RAISE EXCEPTION 'Invalid scope command' USING ERRCODE='22023';END IF;
 IF p_action='organization' THEN
  IF p_payload-ARRAY['id','reason','active']<>'{}'::jsonb OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid organization command' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_authority.organizations(id,active) VALUES(target,(p_payload->>'active')::boolean) ON CONFLICT(id) DO UPDATE SET active=EXCLUDED.active;
 ELSIF p_action='branch' THEN
  IF p_payload-ARRAY['id','reason','organization_id','active']<>'{}'::jsonb OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid branch command' USING ERRCODE='22023';END IF;
  IF EXISTS(SELECT 1 FROM ayuzee_authority.branches WHERE id=target AND organization_id<>(p_payload->>'organization_id')::uuid) THEN RAISE EXCEPTION 'Scope is immutable' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_authority.branches(id,organization_id,active) VALUES(target,(p_payload->>'organization_id')::uuid,(p_payload->>'active')::boolean) ON CONFLICT(id) DO UPDATE SET active=EXCLUDED.active;
 ELSIF p_action='membership' THEN
  IF p_payload-ARRAY['id','reason','user_id','organization_id','branch_id','role','modules','status','expires_at']<>'{}'::jsonb OR jsonb_typeof(p_payload->'modules') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Invalid membership command' USING ERRCODE='22023';END IF;
  v_role:=p_payload->>'role';v_modules:=ARRAY(SELECT jsonb_array_elements_text(p_payload->'modules'));
  IF cardinality(v_modules) NOT BETWEEN 1 AND 20 OR EXISTS(SELECT 1 FROM unnest(v_modules) mod WHERE NOT EXISTS(SELECT 1 FROM ayuzee_authority.role_operations r WHERE r.role=v_role AND r.module=mod)) THEN RAISE EXCEPTION 'Unsupported role modules' USING ERRCODE='22023';END IF;
  IF EXISTS(SELECT 1 FROM ayuzee_authority.memberships WHERE id=target AND(user_id<>(p_payload->>'user_id')::uuid OR organization_id<>(p_payload->>'organization_id')::uuid OR branch_id<>(p_payload->>'branch_id')::uuid OR role<>v_role)) THEN RAISE EXCEPTION 'Membership identity is immutable' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_authority.memberships(id,user_id,organization_id,branch_id,role,modules,status,expires_at) VALUES(target,(p_payload->>'user_id')::uuid,(p_payload->>'organization_id')::uuid,(p_payload->>'branch_id')::uuid,v_role,v_modules,p_payload->>'status',(p_payload->>'expires_at')::timestamptz) ON CONFLICT(id) DO UPDATE SET modules=EXCLUDED.modules,status=EXCLUDED.status,expires_at=EXCLUDED.expires_at;
 ELSIF p_action='resource' THEN
  IF p_payload-ARRAY['id','reason','organization_id','branch_id','module','active']<>'{}'::jsonb OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid resource command' USING ERRCODE='22023';END IF;
  IF EXISTS(SELECT 1 FROM ayuzee_authority.resources WHERE id=target AND(organization_id<>(p_payload->>'organization_id')::uuid OR branch_id<>(p_payload->>'branch_id')::uuid OR module<>p_payload->>'module')) THEN RAISE EXCEPTION 'Resource scope is immutable' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_authority.resources(id,organization_id,branch_id,module,active) VALUES(target,(p_payload->>'organization_id')::uuid,(p_payload->>'branch_id')::uuid,p_payload->>'module',(p_payload->>'active')::boolean) ON CONFLICT(id) DO UPDATE SET active=EXCLUDED.active;
 ELSIF p_action='assignment' THEN
  IF p_payload-ARRAY['id','reason','membership_id','expires_at','active']<>'{}'::jsonb OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' THEN RAISE EXCEPTION 'Invalid assignment command' USING ERRCODE='22023';END IF;
  IF NOT EXISTS(SELECT 1 FROM ayuzee_authority.memberships m JOIN ayuzee_authority.resources r ON r.id=target AND r.organization_id=m.organization_id AND r.branch_id=m.branch_id WHERE m.id=(p_payload->>'membership_id')::uuid AND r.module=ANY(m.modules)) THEN RAISE EXCEPTION 'Foreign assignment scope' USING ERRCODE='42501';END IF;
  INSERT INTO ayuzee_authority.assignments(resource_id,membership_id,expires_at,active) VALUES(target,(p_payload->>'membership_id')::uuid,(p_payload->>'expires_at')::timestamptz,(p_payload->>'active')::boolean) ON CONFLICT(resource_id,membership_id) DO UPDATE SET expires_at=EXCLUDED.expires_at,active=EXCLUDED.active;
 ELSE RAISE EXCEPTION 'Unsupported scope command' USING ERRCODE='22023';END IF;
 INSERT INTO ayuzee_authority.audit(action,target_id,reason) VALUES(p_action,target,v_reason);
 RETURN jsonb_build_object('saved',true);
END $$;
CREATE FUNCTION public.account_authority_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_authority.worker(p_action,p_payload)$$;
CREATE FUNCTION public.account_authority(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_authority.api(p_action,p_payload)$$;
DO $$DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['organizations','branches','memberships','resources','assignments','role_operations','delegations','audit'] LOOP EXECUTE format('ALTER TABLE ayuzee_authority.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON ayuzee_authority.%I FROM PUBLIC,anon,authenticated,service_role',t);END LOOP;END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ayuzee_authority FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.account_authority_worker(text,jsonb),public.account_authority(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.account_authority(text,jsonb),ayuzee_authority.api(text,jsonb) TO authenticated;
-- Own-domain SQL commands can use the private assertion without exposing table grants.
GRANT EXECUTE ON FUNCTION ayuzee_authority.allowed(uuid,uuid,text),ayuzee_authority.assert_operation(uuid,uuid,text),ayuzee_authority.delegated(text,uuid,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.account_authority_worker(text,jsonb),ayuzee_authority.worker(text,jsonb) TO service_role;
COMMIT;
