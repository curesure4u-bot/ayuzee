-- LOCAL-ONLY candidate. No hosted application or credentials. Requires account foundation.
BEGIN;
CREATE SCHEMA ayuzee_identity;
REVOKE ALL ON SCHEMA ayuzee_identity FROM PUBLIC;
GRANT USAGE ON SCHEMA ayuzee_identity TO authenticated,service_role,anon;
ALTER DEFAULT PRIVILEGES IN SCHEMA ayuzee_identity REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
CREATE TABLE ayuzee_identity.profiles(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 full_name text NOT NULL CHECK(length(full_name) BETWEEN 2 AND 100),bio text NOT NULL DEFAULT '' CHECK(length(bio)<=2000),
 city text NOT NULL DEFAULT '' CHECK(length(city)<=100),public_opt_in boolean NOT NULL DEFAULT false,
 category text NOT NULL DEFAULT '' CHECK(category IN('','Ayurveda','Siddha','Unani','Homeopathy','Yoga & Naturopathy')),
 specialization text NOT NULL DEFAULT '' CHECK(length(specialization)<=120),clinic_name text NOT NULL DEFAULT '' CHECK(length(clinic_name)<=150),
 experience_years integer CHECK(experience_years BETWEEN 0 AND 80),fee_paise integer CHECK(fee_paise BETWEEN 0 AND 100000000),
 video_available boolean NOT NULL DEFAULT false,in_clinic_available boolean NOT NULL DEFAULT false,
 languages text[] NOT NULL DEFAULT '{}',revision integer NOT NULL DEFAULT 1,updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE ayuzee_identity.documents(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 object_path text UNIQUE NOT NULL,sha256 text NOT NULL CHECK(sha256 ~ '^[a-f0-9]{64}$'),mime text NOT NULL CHECK(mime IN('application/pdf','image/jpeg','image/png')),
 bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 5242880),created_at timestamptz NOT NULL DEFAULT clock_timestamp(),expires_at timestamptz NOT NULL DEFAULT clock_timestamp()+interval '30 days'
);
CREATE TABLE ayuzee_identity.applications(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 category text NOT NULL CHECK(category IN('doctor','student','therapist','provider','venue_owner','manufacturer')),
 full_name text NOT NULL CHECK(length(full_name) BETWEEN 2 AND 100),credential_reference text NOT NULL CHECK(length(credential_reference) BETWEEN 2 AND 100),
 issuer text NOT NULL CHECK(length(issuer) BETWEEN 2 AND 150),qualification text NOT NULL CHECK(length(qualification) BETWEEN 2 AND 200),
 document_id uuid NOT NULL REFERENCES ayuzee_identity.documents(id),status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','approval_pending','approved','rejected','suspended')),
 revision integer NOT NULL DEFAULT 1,request_key uuid NOT NULL,request_body jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(user_id,category),UNIQUE(user_id,request_key)
);
CREATE TABLE ayuzee_identity.review_grants(
 user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,category text NOT NULL,workspace text NOT NULL,
 expires_at timestamptz NOT NULL,active boolean NOT NULL DEFAULT true,PRIMARY KEY(user_id,category),
 CHECK(category IN('doctor','student','therapist','provider','venue_owner','manufacturer')),
 CHECK((workspace='doctor_admin' AND category IN('doctor','student','therapist')) OR(workspace='admin' AND category IN('provider','venue_owner','manufacturer')))
);
CREATE TABLE ayuzee_identity.decisions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),application_id uuid NOT NULL REFERENCES ayuzee_identity.applications(id),revision integer NOT NULL,
 reviewer_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,outcome text NOT NULL CHECK(outcome IN('approve','reject','suspend')),
 reason text NOT NULL CHECK(length(reason) BETWEEN 10 AND 1000),registry_checked boolean NOT NULL,applied_at timestamptz,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(application_id,revision)
);
CREATE TABLE ayuzee_identity.document_access(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),document_id uuid NOT NULL REFERENCES ayuzee_identity.documents(id),actor_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,workspace text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE ayuzee_identity.managed_grants(user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,category text NOT NULL,application_id uuid NOT NULL REFERENCES ayuzee_identity.applications(id),PRIMARY KEY(user_id,category));
CREATE INDEX identity_app_queue ON ayuzee_identity.applications(category,status,updated_at DESC,id);
CREATE INDEX identity_doc_owner ON ayuzee_identity.documents(user_id);
CREATE INDEX identity_profile_public ON ayuzee_identity.profiles(category,city,id) WHERE public_opt_in;
CREATE FUNCTION ayuzee_identity.live_actor() RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT ayuzee_private.rbac_actor() AND EXISTS(SELECT 1 FROM auth.users u JOIN auth.sessions s ON s.user_id=u.id WHERE u.id=auth.uid() AND u.email_confirmed_at IS NOT NULL AND s.id=NULLIF(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id','')::uuid AND(s.not_after IS NULL OR s.not_after>clock_timestamp()))
$$;
CREATE FUNCTION ayuzee_identity.second_factor(p_actor uuid,p_session uuid) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_actor AND s.aal::text='aal2' AND(s.not_after IS NULL OR s.not_after>clock_timestamp()) AND EXISTS(SELECT 1 FROM auth.mfa_factors f WHERE f.user_id=s.user_id AND f.status::text='verified'))
$$;
CREATE FUNCTION ayuzee_identity.can_review(p_category text,p_workspace text,p_actor uuid DEFAULT auth.uid()) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT p_actor IS NOT NULL AND EXISTS(SELECT 1 FROM ayuzee_identity.review_grants g JOIN public.user_roles r ON r.user_id=g.user_id AND r.role::text=g.workspace WHERE g.user_id=p_actor AND g.category=p_category AND g.workspace=p_workspace AND g.active AND g.expires_at>clock_timestamp())
$$;
CREATE FUNCTION ayuzee_identity.profile_public(p ayuzee_identity.profiles) RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',p.id,'full_name',p.full_name,'bio',p.bio,'city',p.city,'public_opt_in',p.public_opt_in,'category',p.category,'specialization',p.specialization,'clinic_name',p.clinic_name,'experience_years',p.experience_years,'fee_paise',p.fee_paise,'languages',p.languages,'video_available',p.video_available,'in_clinic_available',p.in_clinic_available,'revision',p.revision)
$$;
CREATE FUNCTION ayuzee_identity.application_public(a ayuzee_identity.applications) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT jsonb_build_object('id',a.id,'category',a.category,'full_name',a.full_name,'credential_reference',a.credential_reference,'issuer',a.issuer,'qualification',a.qualification,'document_id',a.document_id,'status',a.status,'revision',a.revision,'updated_at',a.updated_at,'decision',(SELECT jsonb_build_object('outcome',d.outcome,'reason',d.reason,'created_at',d.created_at) FROM ayuzee_identity.decisions d WHERE d.application_id=a.id ORDER BY d.revision DESC LIMIT 1))
$$;
CREATE FUNCTION ayuzee_identity.api(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
DECLARE u uuid:=auth.uid();p ayuzee_identity.profiles;a ayuzee_identity.applications;doc ayuzee_identity.documents;w text:=p_payload->>'workspace';outcome text;body jsonb;
BEGIN
 IF NOT ayuzee_identity.live_actor() OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=u AND role::text=w) THEN RAISE EXCEPTION 'Account access denied' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>10000 THEN RAISE EXCEPTION 'Invalid account request' USING ERRCODE='22023';END IF;
 IF p_action='profile' THEN
  IF p_payload-ARRAY['workspace']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid profile request' USING ERRCODE='22023';END IF;
  SELECT * INTO p FROM ayuzee_identity.profiles WHERE user_id=u;RETURN jsonb_build_object('profile',CASE WHEN p.id IS NULL THEN NULL ELSE ayuzee_identity.profile_public(p) END);
 ELSIF p_action='save_profile' THEN
  IF p_payload-ARRAY['workspace','profile','revision']<>'{}'::jsonb OR jsonb_typeof(p_payload->'profile')<>'object' OR(p_payload->'profile')-ARRAY['full_name','bio','city','public_opt_in','category','specialization','clinic_name','experience_years','fee_paise','languages','video_available','in_clinic_available']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid profile fields' USING ERRCODE='22023';END IF;
  body:=p_payload->'profile';
  IF EXISTS(SELECT 1 FROM jsonb_each(body) x WHERE x.key IN('full_name','bio','city','category','specialization','clinic_name') AND jsonb_typeof(x.value)<>'string') OR EXISTS(SELECT 1 FROM jsonb_each(body) x WHERE x.key IN('experience_years','fee_paise') AND jsonb_typeof(x.value) NOT IN('number','null')) THEN RAISE EXCEPTION 'Invalid profile types' USING ERRCODE='22023';END IF;
  IF length(trim(body->>'full_name')) NOT BETWEEN 2 AND 100 OR body->>'full_name' IS NULL OR jsonb_typeof(body->'public_opt_in') IS DISTINCT FROM 'boolean' OR jsonb_typeof(body->'video_available') IS DISTINCT FROM 'boolean' OR jsonb_typeof(body->'in_clinic_available') IS DISTINCT FROM 'boolean' OR jsonb_typeof(body->'languages') IS DISTINCT FROM 'array' OR jsonb_array_length(body->'languages')>10 OR EXISTS(SELECT 1 FROM jsonb_array_elements(body->'languages') x WHERE jsonb_typeof(x)<>'string' OR length(x#>>'{}') NOT BETWEEN 1 AND 50) THEN RAISE EXCEPTION 'Invalid profile values' USING ERRCODE='22023';END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('profile:'||u,0));SELECT * INTO p FROM ayuzee_identity.profiles WHERE user_id=u FOR UPDATE;
  IF COALESCE(p.revision,0) IS DISTINCT FROM(p_payload->>'revision')::integer THEN RAISE EXCEPTION 'Profile changed; reload before saving' USING ERRCODE='P5601';END IF;
  INSERT INTO ayuzee_identity.profiles(user_id,full_name,bio,city,public_opt_in,category,specialization,clinic_name,experience_years,fee_paise,languages,video_available,in_clinic_available)
  VALUES(u,trim(body->>'full_name'),COALESCE(body->>'bio',''),COALESCE(body->>'city',''),(body->>'public_opt_in')::boolean,COALESCE(body->>'category',''),COALESCE(body->>'specialization',''),COALESCE(body->>'clinic_name',''),(body->>'experience_years')::integer,(body->>'fee_paise')::integer,ARRAY(SELECT jsonb_array_elements_text(body->'languages')),(body->>'video_available')::boolean,(body->>'in_clinic_available')::boolean)
  ON CONFLICT(user_id) DO UPDATE SET full_name=EXCLUDED.full_name,bio=EXCLUDED.bio,city=EXCLUDED.city,public_opt_in=EXCLUDED.public_opt_in,category=EXCLUDED.category,specialization=EXCLUDED.specialization,clinic_name=EXCLUDED.clinic_name,experience_years=EXCLUDED.experience_years,fee_paise=EXCLUDED.fee_paise,languages=EXCLUDED.languages,video_available=EXCLUDED.video_available,in_clinic_available=EXCLUDED.in_clinic_available,revision=profiles.revision+1,updated_at=clock_timestamp() RETURNING * INTO p;
  RETURN jsonb_build_object('profile',ayuzee_identity.profile_public(p));
 ELSIF p_action='applications' THEN
  IF p_payload-ARRAY['workspace']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid applications request' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('applications',COALESCE((SELECT jsonb_agg(ayuzee_identity.application_public(x) ORDER BY x.updated_at DESC,x.id) FROM ayuzee_identity.applications x WHERE user_id=u),'[]'::jsonb));
 ELSIF p_action='submit' THEN
  IF p_payload-ARRAY['workspace','category','full_name','credential_reference','issuer','qualification','document_id','request_key','revision']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid application fields' USING ERRCODE='22023';END IF;
  IF EXISTS(SELECT 1 FROM jsonb_each(p_payload) x WHERE x.key IN('full_name','credential_reference','issuer','qualification','category','document_id','request_key') AND jsonb_typeof(x.value)<>'string') THEN RAISE EXCEPTION 'Invalid application types' USING ERRCODE='22023';END IF;
  IF length(trim(p_payload->>'full_name')) NOT BETWEEN 2 AND 100 OR p_payload->>'full_name' IS NULL OR length(trim(p_payload->>'credential_reference')) NOT BETWEEN 2 AND 100 OR p_payload->>'credential_reference' IS NULL OR length(trim(p_payload->>'issuer')) NOT BETWEEN 2 AND 150 OR p_payload->>'issuer' IS NULL OR length(trim(p_payload->>'qualification')) NOT BETWEEN 2 AND 200 OR p_payload->>'qualification' IS NULL THEN RAISE EXCEPTION 'Application details required' USING ERRCODE='22023';END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('application:'||u||':'||(p_payload->>'category'),0));
  SELECT * INTO a FROM ayuzee_identity.applications WHERE user_id=u AND request_key=(p_payload->>'request_key')::uuid;
  IF FOUND THEN IF a.request_body IS DISTINCT FROM p_payload THEN RAISE EXCEPTION 'Application retry changed' USING ERRCODE='P5602';END IF;RETURN jsonb_build_object('application',ayuzee_identity.application_public(a));END IF;
  SELECT * INTO doc FROM ayuzee_identity.documents WHERE id=(p_payload->>'document_id')::uuid AND user_id=u AND expires_at>clock_timestamp();
  IF NOT FOUND THEN RAISE EXCEPTION 'Verified private upload required' USING ERRCODE='42501';END IF;
  SELECT * INTO a FROM ayuzee_identity.applications WHERE user_id=u AND category=p_payload->>'category' FOR UPDATE;
  IF COALESCE(a.revision,0) IS DISTINCT FROM(p_payload->>'revision')::integer OR(a.id IS NOT NULL AND a.status NOT IN('rejected','suspended')) THEN RAISE EXCEPTION 'Application changed or under review' USING ERRCODE='P5601';END IF;
  INSERT INTO ayuzee_identity.applications(user_id,category,full_name,credential_reference,issuer,qualification,document_id,request_key,request_body)
  VALUES(u,p_payload->>'category',trim(p_payload->>'full_name'),trim(p_payload->>'credential_reference'),trim(p_payload->>'issuer'),trim(p_payload->>'qualification'),doc.id,(p_payload->>'request_key')::uuid,p_payload)
  ON CONFLICT(user_id,category) DO UPDATE SET full_name=EXCLUDED.full_name,credential_reference=EXCLUDED.credential_reference,issuer=EXCLUDED.issuer,qualification=EXCLUDED.qualification,document_id=EXCLUDED.document_id,status='submitted',revision=applications.revision+1,request_key=EXCLUDED.request_key,request_body=EXCLUDED.request_body,updated_at=clock_timestamp() RETURNING * INTO a;
  RETURN jsonb_build_object('application',ayuzee_identity.application_public(a));
 ELSIF p_action='queue' THEN
  IF COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'aal','aal1')<>'aal2' OR NOT ayuzee_identity.second_factor(u,(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid) THEN RAISE EXCEPTION 'Verified second factor required' USING ERRCODE='42501';END IF;
  IF p_payload-ARRAY['workspace','category','page']<>'{}'::jsonb OR NOT ayuzee_identity.can_review(p_payload->>'category',w) THEN RAISE EXCEPTION 'Review access denied' USING ERRCODE='42501';END IF;
  IF(p_payload->>'page')::integer NOT BETWEEN 1 AND 1000 OR p_payload->>'page' IS NULL THEN RAISE EXCEPTION 'Invalid page' USING ERRCODE='22023';END IF;
  RETURN jsonb_build_object('applications',COALESCE((SELECT jsonb_agg(ayuzee_identity.application_public(x) ORDER BY x.updated_at DESC,x.id) FROM(SELECT * FROM ayuzee_identity.applications WHERE category=p_payload->>'category' AND user_id<>u ORDER BY updated_at DESC,id OFFSET((p_payload->>'page')::integer-1)*20 LIMIT 20)x),'[]'::jsonb));
 ELSIF p_action='decide' THEN
  IF COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'aal','aal1')<>'aal2' OR NOT ayuzee_identity.second_factor(u,(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid) THEN RAISE EXCEPTION 'Verified second factor required' USING ERRCODE='42501';END IF;
  IF p_payload-ARRAY['workspace','id','revision','outcome','reason','registry_checked']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid decision fields' USING ERRCODE='22023';END IF;
  SELECT * INTO a FROM ayuzee_identity.applications WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
  IF a.id IS NULL OR a.user_id=u OR NOT ayuzee_identity.can_review(a.category,w) THEN RAISE EXCEPTION 'Review access denied' USING ERRCODE='42501';END IF;
  IF a.revision IS DISTINCT FROM(p_payload->>'revision')::integer OR a.status NOT IN('submitted','approved','approval_pending') THEN RAISE EXCEPTION 'Application changed' USING ERRCODE='P5601';END IF;
  outcome:=p_payload->>'outcome';IF outcome NOT IN('approve','reject','suspend') OR outcome IS NULL OR length(trim(p_payload->>'reason')) NOT BETWEEN 10 AND 1000 OR p_payload->>'reason' IS NULL OR jsonb_typeof(p_payload->'registry_checked') IS DISTINCT FROM 'boolean' OR(outcome='approve' AND(p_payload->>'registry_checked')::boolean IS NOT TRUE) OR(a.status IN('approved','approval_pending') AND outcome<>'suspend') THEN RAISE EXCEPTION 'Valid review evidence and decision required' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_identity.decisions(application_id,revision,reviewer_id,outcome,reason,registry_checked) VALUES(a.id,a.revision,u,outcome,trim(p_payload->>'reason'),(p_payload->>'registry_checked')::boolean);
  UPDATE ayuzee_identity.applications SET status=CASE outcome WHEN 'approve' THEN 'approval_pending' WHEN 'suspend' THEN 'suspended' ELSE 'rejected' END,revision=revision+1,updated_at=clock_timestamp() WHERE id=a.id RETURNING * INTO a;
  RETURN jsonb_build_object('application',ayuzee_identity.application_public(a));
 ELSE RAISE EXCEPTION 'Unsupported account action' USING ERRCODE='22023';END IF;
END $$;
CREATE FUNCTION ayuzee_identity.worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE a ayuzee_identity.applications;d ayuzee_identity.decisions;doc ayuzee_identity.documents;v_user uuid;v_category text;v_workspace text;
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted identity worker required' USING ERRCODE='42501';END IF;
 IF p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>3000 THEN RAISE EXCEPTION 'Invalid worker payload' USING ERRCODE='22023';END IF;
 IF p_action='document' THEN
  IF p_payload-ARRAY['user_id','session_id','object_path','sha256','mime','bytes']<>'{}'::jsonb OR p_payload->>'object_path' !~ ('^'||(p_payload->>'user_id')||'/[a-f0-9-]{36}$') OR p_payload->>'object_path' IS NULL THEN RAISE EXCEPTION 'Invalid private object path' USING ERRCODE='22023';END IF;
  IF NOT EXISTS(SELECT 1 FROM auth.users u JOIN auth.sessions x ON x.user_id=u.id WHERE u.id=(p_payload->>'user_id')::uuid AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL AND x.id=(p_payload->>'session_id')::uuid AND(x.not_after IS NULL OR x.not_after>clock_timestamp())) THEN RAISE EXCEPTION 'Upload session expired' USING ERRCODE='42501';END IF;
  INSERT INTO ayuzee_identity.documents(user_id,object_path,sha256,mime,bytes) VALUES((p_payload->>'user_id')::uuid,p_payload->>'object_path',p_payload->>'sha256',p_payload->>'mime',(p_payload->>'bytes')::integer) RETURNING * INTO doc;RETURN jsonb_build_object('id',doc.id);
 ELSIF p_action='authorize_document' THEN
  IF p_payload-ARRAY['id','user_id','session_id','workspace','aal']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid document reference' USING ERRCODE='22023';END IF;
  v_user:=(p_payload->>'user_id')::uuid;v_workspace:=p_payload->>'workspace';
  IF NOT EXISTS(SELECT 1 FROM auth.users u JOIN auth.sessions x ON x.user_id=u.id WHERE u.id=v_user AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL AND x.id=(p_payload->>'session_id')::uuid AND(x.not_after IS NULL OR x.not_after>clock_timestamp())) OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=v_user AND role::text=v_workspace) THEN RAISE EXCEPTION 'Document unavailable' USING ERRCODE='42501';END IF;
  SELECT * INTO doc FROM ayuzee_identity.documents WHERE id=(p_payload->>'id')::uuid AND user_id IS NOT NULL AND expires_at>clock_timestamp();
  IF doc.id IS NULL OR NOT(doc.user_id=v_user OR EXISTS(SELECT 1 FROM ayuzee_identity.applications app JOIN auth.sessions x ON x.user_id=v_user AND x.id=(p_payload->>'session_id')::uuid WHERE app.document_id=doc.id AND app.user_id IS NOT NULL AND ayuzee_identity.can_review(app.category,v_workspace,v_user) AND p_payload->>'aal'='aal2' AND ayuzee_identity.second_factor(v_user,(p_payload->>'session_id')::uuid))) THEN RAISE EXCEPTION 'Document unavailable' USING ERRCODE='42501';END IF;
  INSERT INTO ayuzee_identity.document_access(document_id,actor_id,workspace) VALUES(doc.id,v_user,v_workspace);
  RETURN jsonb_build_object('object_path',doc.object_path,'sha256',doc.sha256,'mime',doc.mime,'bytes',doc.bytes);
 ELSIF p_action='delegate' THEN
  IF p_payload-ARRAY['user_id','category','workspace','expires_at','active']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid delegation fields' USING ERRCODE='22023';END IF;
  INSERT INTO ayuzee_identity.review_grants(user_id,category,workspace,expires_at,active) VALUES((p_payload->>'user_id')::uuid,p_payload->>'category',p_payload->>'workspace',(p_payload->>'expires_at')::timestamptz,(p_payload->>'active')::boolean) ON CONFLICT(user_id,category) DO UPDATE SET workspace=EXCLUDED.workspace,expires_at=EXCLUDED.expires_at,active=EXCLUDED.active;RETURN jsonb_build_object('saved',true);
 ELSIF p_action='apply' THEN
  IF p_payload-ARRAY['id']<>'{}'::jsonb THEN RAISE EXCEPTION 'Invalid application reference' USING ERRCODE='22023';END IF;
  SELECT * INTO a FROM ayuzee_identity.applications WHERE id=(p_payload->>'id')::uuid FOR UPDATE;
  SELECT * INTO d FROM ayuzee_identity.decisions WHERE application_id=a.id ORDER BY revision DESC LIMIT 1;
  IF a.id IS NULL OR d.id IS NULL OR a.user_id IS NULL THEN RAISE EXCEPTION 'Decision unavailable' USING ERRCODE='42501';END IF;
  IF d.applied_at IS NOT NULL THEN RETURN jsonb_build_object('changed',false);END IF;
  IF d.outcome='approve' AND NOT EXISTS(SELECT 1 FROM ayuzee_identity.review_grants g JOIN public.user_roles r ON r.user_id=g.user_id AND r.role::text=g.workspace WHERE g.user_id=d.reviewer_id AND g.category=a.category AND g.active AND g.expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'Reviewer authority changed' USING ERRCODE='42501';END IF;
  IF d.outcome='approve' AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=a.user_id AND role::text=a.category) AND NOT EXISTS(SELECT 1 FROM ayuzee_identity.managed_grants WHERE user_id=a.user_id AND category=a.category AND application_id=a.id) THEN RAISE EXCEPTION 'Existing role requires separate reconciliation' USING ERRCODE='P5603';END IF;
  UPDATE ayuzee_identity.decisions SET applied_at=clock_timestamp() WHERE id=d.id;
  IF d.outcome='approve' THEN INSERT INTO ayuzee_identity.managed_grants(user_id,category,application_id) VALUES(a.user_id,a.category,a.id) ON CONFLICT(user_id,category) DO NOTHING;
  ELSIF NOT EXISTS(SELECT 1 FROM ayuzee_identity.managed_grants WHERE user_id=a.user_id AND category=a.category AND application_id=a.id) THEN RETURN jsonb_build_object('changed',false);
  ELSE DELETE FROM ayuzee_identity.managed_grants WHERE user_id=a.user_id AND category=a.category AND application_id=a.id;END IF;
  IF d.outcome='approve' THEN UPDATE ayuzee_identity.applications SET status='approved',revision=revision+1 WHERE id=a.id;END IF;
  RETURN jsonb_build_object('changed',true,'user_id',a.user_id,'role',a.category,'grant',d.outcome='approve');
 ELSE RAISE EXCEPTION 'Unsupported worker action' USING ERRCODE='22023';END IF;
END $$;
-- The outer invoker retains the real service_role principal for protected role writes.
CREATE FUNCTION public.professional_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r jsonb;
BEGIN
 r:=ayuzee_identity.worker(p_action,p_payload);
 IF p_action='apply' AND(r->>'changed')::boolean THEN
  IF(r->>'grant')::boolean THEN INSERT INTO public.user_roles(user_id,role) VALUES((r->>'user_id')::uuid,(r->>'role')::public.app_role) ON CONFLICT(user_id,role) DO NOTHING;
  ELSE DELETE FROM public.user_roles WHERE user_id=(r->>'user_id')::uuid AND role::text=r->>'role';END IF;
 END IF;
 RETURN CASE WHEN p_action='apply' THEN jsonb_build_object('applied',true) ELSE r END;
END $$;
CREATE FUNCTION public.professional_portal(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_identity.api(p_action,p_payload)$$;
CREATE FUNCTION ayuzee_identity.public_doctors() RETURNS TABLE(id uuid,full_name text,specialization text,category text,city text,clinic_name text,experience_years integer,consultation_fee numeric,rating numeric,total_reviews integer,video_available boolean,in_clinic_available boolean,languages text[],is_verified boolean,is_approved boolean,public_profile boolean) LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT p.id,p.full_name,NULLIF(p.specialization,''),NULLIF(p.category,''),NULLIF(p.city,''),NULLIF(p.clinic_name,''),p.experience_years,p.fee_paise::numeric/100,NULL::numeric,0,p.video_available,p.in_clinic_available,p.languages,true,true,true
 FROM ayuzee_identity.profiles p JOIN ayuzee_identity.applications a ON a.user_id=p.user_id AND a.category='doctor' AND a.status='approved'
 JOIN auth.users u ON u.id=p.user_id AND u.deleted_at IS NULL AND u.email_confirmed_at IS NOT NULL
 WHERE p.public_opt_in AND EXISTS(SELECT 1 FROM public.user_roles r WHERE r.user_id=p.user_id AND r.role::text='doctor')
$$;
CREATE VIEW public.doctors_public WITH(security_invoker=true) AS SELECT * FROM ayuzee_identity.public_doctors();
DO $$DECLARE t text;BEGIN FOREACH t IN ARRAY ARRAY['profiles','documents','applications','review_grants','decisions','managed_grants','document_access'] LOOP EXECUTE format('ALTER TABLE ayuzee_identity.%I ENABLE ROW LEVEL SECURITY',t);EXECUTE format('REVOKE ALL ON ayuzee_identity.%I FROM PUBLIC,anon,authenticated,service_role',t);END LOOP;END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA ayuzee_identity FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.professional_portal(text,jsonb),public.professional_worker(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_identity.api(text,jsonb),public.professional_portal(text,jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION ayuzee_identity.worker(text,jsonb),public.professional_worker(text,jsonb) TO service_role;
GRANT EXECUTE ON FUNCTION ayuzee_identity.live_actor(),ayuzee_identity.second_factor(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION ayuzee_identity.public_doctors() TO anon,authenticated,service_role;
GRANT SELECT ON public.doctors_public TO anon,authenticated,service_role;
COMMIT;
