-- LOCAL ONLY. Disabled fictional INR payout policy; no real bank integration.
BEGIN;
CREATE TABLE ayuzee_finance.payout_policy(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),enabled boolean NOT NULL DEFAULT false,version integer NOT NULL DEFAULT 1 CHECK(version=1),integration text NOT NULL DEFAULT 'fixture_payouts' CHECK(integration='fixture_payouts'),fee_paise integer NOT NULL DEFAULT 0 CHECK(fee_paise=0));
INSERT INTO ayuzee_finance.payout_policy DEFAULT VALUES;
CREATE TABLE ayuzee_finance.payout_scopes(resource_id uuid PRIMARY KEY REFERENCES ayuzee_authority.resources(id),label text NOT NULL CHECK(length(label) BETWEEN 3 AND 100));
CREATE TABLE ayuzee_finance.beneficiaries(
 id uuid PRIMARY KEY,user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,resource_id uuid NOT NULL REFERENCES ayuzee_finance.payout_scopes(resource_id),
 provider_ref text UNIQUE NOT NULL CHECK(provider_ref~'^ben_fixture_[a-zA-Z0-9]{8,80}$'),label text NOT NULL CHECK(length(label) BETWEEN 3 AND 100),
 verification_sha256 text NOT NULL CHECK(verification_sha256~'^[a-f0-9]{64}$'),expires_at timestamptz NOT NULL,active boolean NOT NULL DEFAULT false
);
CREATE TABLE ayuzee_finance.payouts(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,workspace text NOT NULL,request_key uuid NOT NULL,
 beneficiary_id uuid NOT NULL REFERENCES ayuzee_finance.beneficiaries(id),resource_id uuid NOT NULL REFERENCES ayuzee_authority.resources(id),
 amount_paise bigint NOT NULL CHECK(amount_paise BETWEEN 1 AND 1000000000),fee_paise integer NOT NULL DEFAULT 0 CHECK(fee_paise=0),policy_version integer NOT NULL CHECK(policy_version=1),
 hold_event_id uuid UNIQUE NOT NULL REFERENCES ayuzee_finance.events(id),return_event_id uuid UNIQUE REFERENCES ayuzee_finance.events(id),
 state text NOT NULL CHECK(state IN('pending_approval','approved','processing','submitted','paid','failed','rejected','cancelled','review_required')),
 approved_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,approval_session uuid,reason text,
 attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 5),lease_token uuid,lease_until timestamptz,attempted_at timestamptz,next_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 provider_transfer_id text UNIQUE,last_code text,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(user_id,request_key)
);
CREATE INDEX finance_payout_owner ON ayuzee_finance.payouts(user_id,created_at DESC,id);
CREATE INDEX finance_payout_queue ON ayuzee_finance.payouts(resource_id,state,created_at,id);
CREATE TABLE ayuzee_finance.payout_audit(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),payout_id uuid REFERENCES ayuzee_finance.payouts(id),actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,kind text NOT NULL,reason text,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE FUNCTION ayuzee_finance.payout_public(p ayuzee_finance.payouts) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',p.id,'beneficiary_id',p.beneficiary_id,'label',(SELECT label FROM ayuzee_finance.beneficiaries WHERE id=p.beneficiary_id),'amount_paise',p.amount_paise::text,'fee_paise',p.fee_paise,'state',p.state,'created_at',p.created_at)
$$;
CREATE FUNCTION ayuzee_finance.payout_eligible(p_user uuid,p_workspace text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT p_workspace IN('doctor','therapist','provider','venue_owner','manufacturer') AND EXISTS(SELECT 1 FROM auth.users a JOIN public.user_roles r ON r.user_id=a.id AND r.role::text=p_workspace WHERE a.id=p_user AND a.deleted_at IS NULL AND a.email_confirmed_at IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM ayuzee_identity.applications a WHERE a.user_id=p_user AND a.category=p_workspace AND a.status<>'approved')
 AND CASE WHEN p_workspace='doctor' THEN ayuzee_authority.credential_valid(p_user,'branch_doctor') ELSE EXISTS(SELECT 1 FROM ayuzee_identity.applications a WHERE a.user_id=p_user AND a.category=p_workspace AND a.status='approved') END
$$;
CREATE FUNCTION ayuzee_finance.payout_authorizer(p ayuzee_finance.payouts) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT p.approved_by IS NOT NULL AND p.approved_by IS DISTINCT FROM p.user_id AND ayuzee_identity.second_factor(p.approved_by,p.approval_session)
 AND EXISTS(SELECT 1 FROM auth.users u JOIN public.user_roles r ON r.user_id=u.id AND r.role::text='accounts_admin'
 JOIN ayuzee_authority.delegations d ON d.user_id=u.id AND d.workspace='accounts_admin'
 JOIN ayuzee_authority.resources t ON t.id=p.resource_id AND t.module='finance' AND t.module=d.module AND t.organization_id=d.organization_id AND t.branch_id=d.branch_id
 JOIN ayuzee_authority.organizations o ON o.id=t.organization_id JOIN ayuzee_authority.branches b ON b.id=t.branch_id AND b.organization_id=o.id
 WHERE u.id=p.approved_by AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL AND d.active AND d.expires_at>clock_timestamp() AND 'approve'=ANY(d.operations) AND t.active AND o.active AND b.active)
$$;
CREATE FUNCTION ayuzee_finance.payout_api(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE w text:=p_payload->>'workspace';u uuid:=auth.uid();p ayuzee_finance.payouts;b ayuzee_finance.beneficiaries;v_id uuid:=gen_random_uuid();event uuid;amount bigint;result jsonb;page integer;target uuid;
BEGIN
 IF NOT ayuzee_identity.live_actor() OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=u AND role::text=w) THEN RAISE EXCEPTION 'Payout access denied' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>2000 THEN RAISE EXCEPTION 'Invalid payout request' USING ERRCODE='22023';END IF;
 IF p_action='scopes' THEN
  IF p_payload-ARRAY['workspace','page']<>'{}'::jsonb OR w<>'accounts_admin' OR COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'aal','aal1')<>'aal2' OR NOT ayuzee_identity.second_factor(u,(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid) THEN RAISE EXCEPTION 'Current finance session required' USING ERRCODE='42501';END IF;
  page:=COALESCE((p_payload->>'page')::integer,1);IF page NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Invalid scope page' USING ERRCODE='22023';END IF;
  WITH selected AS(SELECT s.* FROM ayuzee_finance.payout_scopes s WHERE ayuzee_authority.delegated(w,s.resource_id,'read') ORDER BY s.label,s.resource_id OFFSET(page-1)*20 LIMIT 21),numbered AS(SELECT *,row_number()OVER(ORDER BY label,resource_id)rn FROM selected)
  SELECT jsonb_build_object('items',COALESCE(jsonb_agg(jsonb_build_object('id',resource_id,'label',label) ORDER BY rn)FILTER(WHERE rn<=20),'[]'::jsonb),'hasMore',count(*)>20) INTO result FROM numbered;RETURN result;
 ELSIF p_action IN('beneficiaries','history','queue') THEN
  IF p_payload-ARRAY['workspace','page','resource_id']<>'{}'::jsonb OR(p_action<>'queue' AND p_payload?'resource_id') THEN RAISE EXCEPTION 'Invalid payout fields' USING ERRCODE='22023';END IF;
  page:=COALESCE((p_payload->>'page')::integer,1);IF page NOT BETWEEN 1 AND 1000 THEN RAISE EXCEPTION 'Invalid payout page' USING ERRCODE='22023';END IF;
  IF p_action='beneficiaries' THEN
   WITH selected AS(SELECT * FROM ayuzee_finance.beneficiaries WHERE user_id=u AND active AND expires_at>clock_timestamp() ORDER BY label,id OFFSET(page-1)*20 LIMIT 21),numbered AS(SELECT *,row_number()OVER(ORDER BY label,id)rn FROM selected)
   SELECT jsonb_build_object('items',COALESCE(jsonb_agg(jsonb_build_object('id',id,'label',label,'expires_at',expires_at) ORDER BY rn)FILTER(WHERE rn<=20),'[]'::jsonb),'hasMore',count(*)>20) INTO result FROM numbered;RETURN result;
  END IF;
  IF p_action='queue' THEN
   target:=(p_payload->>'resource_id')::uuid;IF w<>'accounts_admin' OR target IS NULL OR NOT EXISTS(SELECT 1 FROM ayuzee_authority.resources WHERE id=target AND module='finance') THEN RAISE EXCEPTION 'Scoped finance queue required' USING ERRCODE='42501';END IF;
   PERFORM ayuzee_authority.assert_delegated(w,target,'read');
  END IF;
  WITH selected AS(SELECT x.* FROM ayuzee_finance.payouts x WHERE(p_action='history' AND x.user_id=u)OR(p_action='queue' AND x.resource_id=target) ORDER BY x.created_at DESC,x.id DESC OFFSET(page-1)*20 LIMIT 21),numbered AS(SELECT id,row_number()OVER(ORDER BY created_at DESC,id DESC)rn FROM selected)
  SELECT jsonb_build_object('items',COALESCE(jsonb_agg(ayuzee_finance.payout_public(x) ORDER BY x.created_at DESC,x.id DESC)FILTER(WHERE n.rn<=20),'[]'::jsonb),'hasMore',count(*)>20) INTO result FROM numbered n JOIN ayuzee_finance.payouts x ON x.id=n.id;RETURN result;
 ELSIF p_action='request' THEN
  IF p_payload-ARRAY['workspace','beneficiary_id','amount_paise','request_key']<>'{}'::jsonb OR jsonb_typeof(p_payload->'amount_paise') IS DISTINCT FROM 'string' OR COALESCE(p_payload->>'amount_paise','')!~'^[1-9][0-9]{0,9}$' OR(p_payload->>'request_key')::uuid IS NULL THEN RAISE EXCEPTION 'Exact integer paise and request key required' USING ERRCODE='22023';END IF;
  amount:=(p_payload->>'amount_paise')::bigint;IF amount>1000000000 OR NOT ayuzee_finance.payout_eligible(u,w) THEN RAISE EXCEPTION 'Payout eligibility required' USING ERRCODE='42501';END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('payout:'||u||':'||(p_payload->>'request_key'),0));
  SELECT * INTO p FROM ayuzee_finance.payouts WHERE user_id=u AND request_key=(p_payload->>'request_key')::uuid;
  IF FOUND THEN IF p.beneficiary_id IS DISTINCT FROM(p_payload->>'beneficiary_id')::uuid OR p.amount_paise<>amount OR p.workspace<>w THEN RAISE EXCEPTION 'Payout retry changed' USING ERRCODE='P6002';END IF;RETURN jsonb_build_object('payout',ayuzee_finance.payout_public(p));END IF;
  SELECT resource_id INTO target FROM ayuzee_finance.beneficiaries WHERE id=(p_payload->>'beneficiary_id')::uuid AND user_id=u;
  PERFORM id FROM ayuzee_authority.resources WHERE id=target AND module='finance' AND active FOR UPDATE;
  SELECT * INTO b FROM ayuzee_finance.beneficiaries WHERE id=(p_payload->>'beneficiary_id')::uuid AND user_id=u FOR SHARE;
  IF b.id IS NULL OR NOT b.active OR b.expires_at<=clock_timestamp() OR NOT EXISTS(SELECT 1 FROM ayuzee_authority.resources t JOIN ayuzee_authority.organizations o ON o.id=t.organization_id JOIN ayuzee_authority.branches x ON x.id=t.branch_id AND x.organization_id=o.id WHERE t.id=b.resource_id AND t.module='finance' AND t.active AND o.active AND x.active) THEN RAISE EXCEPTION 'Verified beneficiary required' USING ERRCODE='42501';END IF;
  IF NOT(SELECT enabled FROM ayuzee_finance.payout_policy WHERE singleton FOR SHARE) THEN RAISE EXCEPTION 'Payouts unavailable' USING ERRCODE='P6000';END IF;
  IF NOT ayuzee_identity.live_actor() OR NOT ayuzee_finance.payout_eligible(u,w) THEN RAISE EXCEPTION 'Payout access revoked' USING ERRCODE='42501';END IF;
  event:=ayuzee_finance.program_delta(u,'INR_PAISE',-amount,'fixture_payout_hold',v_id);
  IF NOT ayuzee_identity.live_actor() OR NOT ayuzee_finance.payout_eligible(u,w) THEN RAISE EXCEPTION 'Payout access revoked while reserving funds' USING ERRCODE='42501';END IF;
  INSERT INTO ayuzee_finance.payouts(id,user_id,workspace,request_key,beneficiary_id,resource_id,amount_paise,policy_version,hold_event_id,state) VALUES(v_id,u,w,(p_payload->>'request_key')::uuid,b.id,b.resource_id,amount,1,event,'pending_approval') RETURNING * INTO p;
  INSERT INTO ayuzee_finance.payout_audit(payout_id,actor_id,kind)VALUES(p.id,u,'requested');RETURN jsonb_build_object('payout',ayuzee_finance.payout_public(p));
 ELSIF p_action='cancel' THEN
  IF p_payload-ARRAY['workspace','id','reason']<>'{}'::jsonb OR length(trim(COALESCE(p_payload->>'reason',''))) NOT BETWEEN 10 AND 500 THEN RAISE EXCEPTION 'Cancellation reason required' USING ERRCODE='22023';END IF;
  SELECT resource_id INTO target FROM ayuzee_finance.payouts WHERE id=(p_payload->>'id')::uuid AND user_id=u;PERFORM id FROM ayuzee_authority.resources WHERE id=target FOR UPDATE;
  SELECT * INTO p FROM ayuzee_finance.payouts WHERE id=(p_payload->>'id')::uuid AND user_id=u FOR UPDATE;
  IF p.id IS NULL THEN RAISE EXCEPTION 'Owned payout required' USING ERRCODE='42501';END IF;
  IF p.state='cancelled' AND p.reason=trim(p_payload->>'reason') THEN RETURN jsonb_build_object('payout',ayuzee_finance.payout_public(p));END IF;
  IF p.attempted_at IS NOT NULL OR p.state NOT IN('pending_approval','approved','processing','review_required') THEN RAISE EXCEPTION 'Submitted transfers must be reconciled, not cancelled' USING ERRCODE='P6004';END IF;
  event:=ayuzee_finance.program_delta(p.user_id,'INR_PAISE',p.amount_paise,'fixture_payout_return',p.id);
  UPDATE ayuzee_finance.payouts SET state='cancelled',return_event_id=event,lease_token=NULL,lease_until=NULL,reason=trim(p_payload->>'reason'),updated_at=clock_timestamp() WHERE id=p.id RETURNING * INTO p;
  INSERT INTO ayuzee_finance.payout_audit(payout_id,actor_id,kind,reason)VALUES(p.id,u,'cancelled',p.reason);RETURN jsonb_build_object('payout',ayuzee_finance.payout_public(p));
 ELSIF p_action IN('decide','recover') THEN
  IF p_payload-ARRAY['workspace','id','decision','reason']<>'{}'::jsonb OR length(trim(COALESCE(p_payload->>'reason',''))) NOT BETWEEN 10 AND 500 THEN RAISE EXCEPTION 'Decision and reason required' USING ERRCODE='22023';END IF;
  SELECT resource_id INTO target FROM ayuzee_finance.payouts WHERE id=(p_payload->>'id')::uuid;
  IF w<>'accounts_admin' OR NOT EXISTS(SELECT 1 FROM ayuzee_authority.resources WHERE id=target AND module='finance') THEN RAISE EXCEPTION 'Finance delegation required' USING ERRCODE='42501';END IF;
  PERFORM ayuzee_authority.assert_delegated(w,target,'approve');
  SELECT * INTO p FROM ayuzee_finance.payouts WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
  IF p.id IS NULL OR p.user_id=u THEN RAISE EXCEPTION 'Independent finance reviewer required' USING ERRCODE='42501';END IF;
  IF p_action='recover' THEN
   IF p.state<>'review_required' OR p.attempted_at IS NULL THEN RAISE EXCEPTION 'Only uncertain transfers can be reconciled' USING ERRCODE='P6001';END IF;
   UPDATE ayuzee_finance.payouts SET attempts=0,next_at=clock_timestamp(),updated_at=clock_timestamp() WHERE id=p.id;
   INSERT INTO ayuzee_finance.payout_audit(payout_id,actor_id,kind,reason)VALUES(p.id,u,'recovery_authorized',trim(p_payload->>'reason'));RETURN jsonb_build_object('payout',ayuzee_finance.payout_public(p));
  END IF;
  IF p_payload->>'decision' NOT IN('approve','reject') OR p_payload->>'decision' IS NULL THEN RAISE EXCEPTION 'Invalid payout decision' USING ERRCODE='22023';END IF;
  IF p.state IN('approved','rejected') AND p.approved_by=u AND p.reason=trim(p_payload->>'reason') AND((p.state='approved')=(p_payload->>'decision'='approve')) THEN RETURN jsonb_build_object('payout',ayuzee_finance.payout_public(p));END IF;
  IF p.state<>'pending_approval' THEN RAISE EXCEPTION 'Payout already decided' USING ERRCODE='P6001';END IF;
  IF p_payload->>'decision'='reject' THEN event:=ayuzee_finance.program_delta(p.user_id,'INR_PAISE',p.amount_paise,'fixture_payout_return',p.id);END IF;
  UPDATE ayuzee_finance.payouts SET state=CASE WHEN p_payload->>'decision'='approve' THEN 'approved' ELSE 'rejected' END,approved_by=u,approval_session=(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid,reason=trim(p_payload->>'reason'),return_event_id=event,updated_at=clock_timestamp() WHERE id=p.id RETURNING * INTO p;
  INSERT INTO ayuzee_finance.payout_audit(payout_id,actor_id,kind,reason)VALUES(p.id,u,p.state,p.reason);RETURN jsonb_build_object('payout',ayuzee_finance.payout_public(p));
 ELSE RAISE EXCEPTION 'Unsupported payout action' USING ERRCODE='22023';END IF;
END $$;
CREATE FUNCTION ayuzee_finance.payout_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE p ayuzee_finance.payouts;b ayuzee_finance.beneficiaries;target uuid;token uuid;event uuid;observed text;v_state text;v_code text;
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted payout worker required' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>3000 THEN RAISE EXCEPTION 'Invalid payout command' USING ERRCODE='22023';END IF;
 IF p_action='scope' THEN
  IF p_payload-ARRAY['id','label']<>'{}'::jsonb OR NOT EXISTS(SELECT 1 FROM ayuzee_authority.resources WHERE id=(p_payload->>'id')::uuid AND module='finance' AND active) THEN RAISE EXCEPTION 'Finance resource required' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_finance.payout_scopes(resource_id,label)VALUES((p_payload->>'id')::uuid,p_payload->>'label');RETURN jsonb_build_object('saved',true);
 ELSIF p_action='beneficiary' THEN
  IF p_payload-ARRAY['id','user_id','resource_id','provider_ref','label','verification_sha256','expires_at']<>'{}'::jsonb OR NOT EXISTS(SELECT 1 FROM ayuzee_authority.resources WHERE id=(p_payload->>'resource_id')::uuid AND module='finance' AND active) OR(p_payload->>'expires_at')::timestamptz<=clock_timestamp() THEN RAISE EXCEPTION 'Verified finance destination required' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_finance.beneficiaries(id,user_id,resource_id,provider_ref,label,verification_sha256,expires_at,active) VALUES((p_payload->>'id')::uuid,(p_payload->>'user_id')::uuid,(p_payload->>'resource_id')::uuid,p_payload->>'provider_ref',p_payload->>'label',p_payload->>'verification_sha256',(p_payload->>'expires_at')::timestamptz,true);RETURN jsonb_build_object('saved',true);
 ELSIF p_action='revoke_beneficiary' THEN
  IF p_payload-ARRAY['id','reason']<>'{}'::jsonb OR length(trim(COALESCE(p_payload->>'reason',''))) NOT BETWEEN 10 AND 500 THEN RAISE EXCEPTION 'Revocation reason required' USING ERRCODE='22023';END IF;
  SELECT resource_id INTO target FROM ayuzee_finance.beneficiaries WHERE id=(p_payload->>'id')::uuid;PERFORM id FROM ayuzee_authority.resources WHERE id=target FOR UPDATE;
  UPDATE ayuzee_finance.beneficiaries SET active=false WHERE id=(p_payload->>'id')::uuid;INSERT INTO ayuzee_authority.audit(action,target_id,reason)VALUES('beneficiary_revoked',(p_payload->>'id')::uuid,trim(p_payload->>'reason'));RETURN jsonb_build_object('revoked',true);
 ELSIF p_action='jobs' THEN
  IF p_payload<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid payout queue' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('jobs',COALESCE((SELECT jsonb_agg(id) FROM(SELECT id FROM ayuzee_finance.payouts WHERE attempts<5 AND next_at<=clock_timestamp() AND(state IN('approved','submitted','review_required') OR(state='processing' AND lease_until<clock_timestamp())) ORDER BY created_at,id LIMIT 20)x),'[]'::jsonb));
 END IF;
 IF p_action NOT IN('claim','mark_sent','observe','uncertain') OR p_payload-ARRAY['id','lease_token','reference','beneficiary_ref','transfer_id','amount_paise','fee_paise','currency','state']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid payout work fields' USING ERRCODE='22023';END IF;
 SELECT resource_id INTO target FROM ayuzee_finance.payouts WHERE id=(p_payload->>'id')::uuid;PERFORM id FROM ayuzee_authority.resources WHERE id=target FOR UPDATE;
 SELECT * INTO p FROM ayuzee_finance.payouts WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
 IF p.id IS NULL THEN RAISE EXCEPTION 'Payout unavailable' USING ERRCODE='42501';END IF;
 SELECT * INTO b FROM ayuzee_finance.beneficiaries WHERE id=p.beneficiary_id FOR SHARE;
 PERFORM 1 FROM ayuzee_authority.delegations WHERE user_id=p.approved_by AND workspace='accounts_admin' FOR SHARE;
 PERFORM 1 FROM auth.sessions WHERE id=p.approval_session FOR SHARE;
 PERFORM 1 FROM public.user_roles WHERE user_id IN(p.approved_by,p.user_id) FOR SHARE;
 PERFORM 1 FROM ayuzee_authority.organizations o JOIN ayuzee_authority.resources t ON t.organization_id=o.id WHERE t.id=p.resource_id FOR SHARE OF o;
 PERFORM 1 FROM ayuzee_authority.branches x JOIN ayuzee_authority.resources t ON t.branch_id=x.id WHERE t.id=p.resource_id FOR SHARE OF x;
 PERFORM 1 FROM ayuzee_identity.applications WHERE user_id=p.user_id FOR SHARE;
 IF p_action='claim' THEN
  IF p_payload-ARRAY['id']<>'{}'::jsonb OR p.attempts>=5 OR p.next_at>clock_timestamp() OR p.state NOT IN('approved','submitted','review_required','processing') OR(p.state='processing' AND p.lease_until>=clock_timestamp()) THEN RAISE EXCEPTION 'Payout claimed or unavailable' USING ERRCODE='P6003';END IF;
  IF p.attempted_at IS NULL AND(NOT b.active OR b.expires_at<=clock_timestamp() OR NOT ayuzee_finance.payout_authorizer(p) OR NOT ayuzee_finance.payout_eligible(p.user_id,p.workspace) OR NOT(SELECT enabled FROM ayuzee_finance.payout_policy WHERE singleton FOR SHARE)) THEN RAISE EXCEPTION 'Current approval and beneficiary required' USING ERRCODE='42501';END IF;
  token:=gen_random_uuid();UPDATE ayuzee_finance.payouts SET state='processing',attempts=attempts+1,lease_token=token,lease_until=clock_timestamp()+interval '30 seconds',updated_at=clock_timestamp() WHERE id=p.id;
  RETURN jsonb_build_object('id',p.id,'lease_token',token,'reference',p.id,'beneficiary_ref',b.provider_ref,'amount_paise',p.amount_paise::text,'fee_paise',p.fee_paise,'currency','INR','reconcile',p.attempted_at IS NOT NULL);
 END IF;
 IF p.state<>'processing' OR p.lease_token IS DISTINCT FROM(p_payload->>'lease_token')::uuid OR p.lease_until<=clock_timestamp() THEN RAISE EXCEPTION 'Current payout lease required' USING ERRCODE='P6003';END IF;
 IF p_action='mark_sent' THEN
  IF p_payload-ARRAY['id','lease_token']<>'{}'::jsonb OR p.attempted_at IS NOT NULL THEN RAISE EXCEPTION 'Reconcile the original transfer' USING ERRCODE='P6004';END IF;
  IF NOT b.active OR b.expires_at<=clock_timestamp() OR NOT ayuzee_finance.payout_authorizer(p) OR NOT ayuzee_finance.payout_eligible(p.user_id,p.workspace) OR NOT(SELECT enabled FROM ayuzee_finance.payout_policy WHERE singleton FOR SHARE) THEN RAISE EXCEPTION 'Transfer authorization revoked' USING ERRCODE='42501';END IF;
  UPDATE ayuzee_finance.payouts SET attempted_at=clock_timestamp() WHERE id=p.id;INSERT INTO ayuzee_finance.payout_audit(payout_id,actor_id,kind)VALUES(p.id,p.approved_by,'submission_authorized');RETURN jsonb_build_object('send',true);
 ELSIF p_action='uncertain' THEN
  IF p_payload-ARRAY['id','lease_token']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid uncertain outcome' USING ERRCODE='22023';END IF;v_state:='review_required';v_code:='OUTCOME_UNKNOWN';
 ELSE
  IF p.attempted_at IS NULL OR p_payload->>'reference' IS DISTINCT FROM p.id::text OR p_payload->>'beneficiary_ref' IS DISTINCT FROM b.provider_ref OR p_payload->>'amount_paise' IS DISTINCT FROM p.amount_paise::text OR p_payload->>'fee_paise' IS DISTINCT FROM p.fee_paise::text OR p_payload->>'currency' IS DISTINCT FROM 'INR' OR COALESCE(p_payload->>'transfer_id','')!~'^fixture_payout_[a-zA-Z0-9]{8,80}$' OR(p.provider_transfer_id IS NOT NULL AND p.provider_transfer_id IS DISTINCT FROM p_payload->>'transfer_id') THEN v_state:='review_required';v_code:='PROVIDER_BINDING_MISMATCH';
  ELSE
   observed:=p_payload->>'state';IF observed NOT IN('paid','failed','pending') OR observed IS NULL THEN v_state:='review_required';v_code:='PROVIDER_OUTCOME_UNRESOLVED';
   ELSE v_state:=CASE WHEN observed='pending' THEN 'submitted' ELSE observed END;END IF;
   IF v_state='failed' THEN event:=ayuzee_finance.program_delta(p.user_id,'INR_PAISE',p.amount_paise,'fixture_payout_return',p.id);END IF;
   UPDATE ayuzee_finance.payouts SET provider_transfer_id=p_payload->>'transfer_id' WHERE id=p.id;
  END IF;
 END IF;
 UPDATE ayuzee_finance.payouts SET state=v_state,last_code=v_code,return_event_id=event,lease_token=NULL,lease_until=NULL,next_at=clock_timestamp()+interval '1 minute',updated_at=clock_timestamp() WHERE id=p.id;
 INSERT INTO ayuzee_finance.payout_audit(payout_id,kind,reason)VALUES(p.id,'provider_'||v_state,v_code);RETURN jsonb_build_object('state',v_state);
END $$;
CREATE FUNCTION public.finance_payouts(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_finance.payout_api(p_action,p_payload)$$;
CREATE FUNCTION public.finance_payout_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_finance.payout_worker(p_action,p_payload)$$;
DO $$DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['payout_policy','payout_scopes','beneficiaries','payouts','payout_audit'] LOOP EXECUTE format('ALTER TABLE ayuzee_finance.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON ayuzee_finance.%I FROM PUBLIC,anon,authenticated,service_role',t);END LOOP;END $$;
REVOKE ALL ON FUNCTION ayuzee_finance.payout_public(ayuzee_finance.payouts),ayuzee_finance.payout_eligible(uuid,text),ayuzee_finance.payout_authorizer(ayuzee_finance.payouts),ayuzee_finance.payout_api(text,jsonb),ayuzee_finance.payout_worker(text,jsonb),public.finance_payouts(text,jsonb),public.finance_payout_worker(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_finance.payout_api(text,jsonb),public.finance_payouts(text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION ayuzee_finance.payout_worker(text,jsonb),public.finance_payout_worker(text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
