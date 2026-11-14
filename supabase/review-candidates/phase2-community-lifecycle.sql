-- Forward LOCAL candidate. Current Auth/professional state and explicitly
-- assigned moderation; raw browser tables are closed in favour of scoped RPCs.
BEGIN;
CREATE TABLE ayuzee_private.community_moderators(
 user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,workspace text NOT NULL CHECK(workspace IN('admin','super_admin','content_admin')),
 audiences text[] NOT NULL CHECK(cardinality(audiences) BETWEEN 1 AND 3 AND audiences<@ARRAY['public','doctor','patient']),
 active boolean NOT NULL DEFAULT false,expires_at timestamptz NOT NULL,PRIMARY KEY(user_id,workspace)
);
ALTER TABLE ayuzee_private.community_moderators ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ayuzee_private.community_moderators FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION ayuzee_private.community_actor(w text) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT ayuzee_identity.live_actor() AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role::text=w)
 AND NOT EXISTS(SELECT 1 FROM ayuzee_identity.applications WHERE user_id=auth.uid() AND category=w AND status<>'approved')
 AND(w<>'doctor' OR ayuzee_authority.credential_valid(auth.uid(),'branch_doctor'))
$$;
CREATE FUNCTION ayuzee_private.community_mod_audiences(w text) RETURNS text[] LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT COALESCE(array_agg(DISTINCT audience),'{}'::text[]) FROM ayuzee_private.community_moderators g
 JOIN public.user_roles r ON r.user_id=g.user_id AND r.role::text=g.workspace CROSS JOIN LATERAL unnest(g.audiences)audience
 WHERE g.user_id=auth.uid() AND(w IS NULL OR g.workspace=w) AND g.active AND g.expires_at>clock_timestamp()
 AND ayuzee_identity.live_actor() AND COALESCE(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'aal','aal1')='aal2'
 AND ayuzee_identity.second_factor(auth.uid(),(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid)
$$;
CREATE FUNCTION ayuzee_private.community_lock_actor(w text) RETURNS void LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS $$
BEGIN
 PERFORM 1 FROM auth.sessions WHERE user_id=auth.uid() AND id=(NULLIF(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id')::uuid FOR SHARE;
 PERFORM 1 FROM public.user_roles WHERE user_id=auth.uid() AND role::text=w FOR SHARE;
 PERFORM 1 FROM ayuzee_identity.applications WHERE user_id=auth.uid() AND category=w FOR SHARE;
 IF w='doctor' THEN PERFORM 1 FROM public.doctors WHERE user_id=auth.uid() FOR SHARE;END IF;
 PERFORM 1 FROM ayuzee_private.community_moderators WHERE user_id=auth.uid() AND workspace=w FOR SHARE;
 IF NOT ayuzee_private.community_actor(w) THEN RAISE EXCEPTION 'Current community access required' USING ERRCODE='42501';END IF;
END $$;
CREATE OR REPLACE FUNCTION ayuzee_private.community_doctor() RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$SELECT ayuzee_private.community_actor('doctor')$$;
CREATE OR REPLACE FUNCTION ayuzee_private.community_can_read(p_id uuid) RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $$
 SELECT ayuzee_identity.live_actor() AND EXISTS(SELECT 1 FROM public.feed_posts p WHERE p.id=p_id AND p.is_published IS TRUE AND p.community_hidden IS FALSE
 AND(p.visibility='public' OR(p.visibility='doctor' AND ayuzee_private.community_doctor()) OR p.visibility=ANY(ayuzee_private.community_mod_audiences(NULL)) OR(p.visibility='patient' AND EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=auth.uid() AND role::text='patient'))))
$$;
-- Transform only the pinned predecessor body. Unknown drift fails closed.
DO $patch$
DECLARE original text;updated text;
BEGIN
 SELECT prosrc INTO original FROM pg_proc WHERE oid='ayuzee_private.community_portal(text,jsonb)'::regprocedure;
 IF md5(original)<>'1d70efa4ffe735ecb3a161e8049e194e' THEN RAISE EXCEPTION 'Community predecessor changed; review a compatible forward update';END IF;
 updated:=replace(original,'order_sql text;','order_sql text; mod_audiences text[];');
 updated:=replace(updated,' IF NOT ayuzee_private.rbac_actor() OR w IS NULL',' PERFORM ayuzee_private.community_lock_actor(w);'||chr(10)||' IF NOT ayuzee_private.community_actor(w) OR w IS NULL');
 updated:=replace(updated,$old$is_mod:=w IN ('admin','super_admin','content_admin');$old$,$new$mod_audiences:=ayuzee_private.community_mod_audiences(w); is_mod:=cardinality(mod_audiences)>0;$new$);
 updated:=replace(updated,'OR $4)','OR p.visibility=ANY($12))');
 updated:=replace(updated,'page_no,v;','page_no,v,mod_audiences;');
 updated:=replace(updated,$old$(is_mod AND p_action='comments')$old$,$new$(v_post.visibility=ANY(mod_audiences) AND p_action='comments')$new$);
 updated:=replace(updated,'WHERE r.decision IS NULL ORDER BY r.created_at,r.id LIMIT 50',$new$WHERE r.decision IS NULL AND p.author_user_id<>u AND p.visibility=ANY(mod_audiences) ORDER BY r.created_at,r.id LIMIT 50$new$);
 updated:=replace(updated,$old$SELECT * INTO v_report FROM public.community_reports WHERE id=(p_payload->>'id')::uuid AND decision IS NULL FOR UPDATE;$old$,$new$SELECT post_id INTO target FROM public.community_reports WHERE id=(p_payload->>'id')::uuid;
  PERFORM 1 FROM public.feed_posts WHERE id=target FOR UPDATE;
  SELECT * INTO v_report FROM public.community_reports WHERE id=(p_payload->>'id')::uuid AND decision IS NULL AND post_id=target FOR UPDATE;$new$);
 updated:=replace(updated,'  UPDATE public.community_reports SET decision=', $new$  IF NOT ayuzee_private.community_actor(w) OR NOT EXISTS(SELECT 1 FROM public.feed_posts WHERE id=v_report.post_id AND author_user_id<>u AND visibility=ANY(ayuzee_private.community_mod_audiences(w))) THEN RAISE EXCEPTION 'Assigned independent moderation required' USING ERRCODE='42501';END IF;
  UPDATE public.community_reports SET decision=$new$);
 updated:=replace(updated,$old$SELECT * INTO v_comment FROM public.feed_comments WHERE id=(p_payload->>'id')::uuid FOR UPDATE;$old$,$new$SELECT post_id INTO target FROM public.feed_comments WHERE id=(p_payload->>'id')::uuid;
  PERFORM 1 FROM public.feed_posts WHERE id=target FOR UPDATE;
  SELECT * INTO v_comment FROM public.feed_comments WHERE id=(p_payload->>'id')::uuid AND post_id=target FOR UPDATE;$new$);
 IF updated=original OR position('OR $4)' in updated)>0 OR position('community_lock_actor(w)' in updated)=0 THEN RAISE EXCEPTION 'Community forward transform is incomplete';END IF;
 EXECUTE format($ddl$CREATE OR REPLACE FUNCTION ayuzee_private.community_portal(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s' AS %L$ddl$,updated);
END $patch$;
-- RPCs project the selected workspace. Raw table access would combine all
-- grants on the JWT and bypass that explicit choice, so close table AND columns.
DO $$DECLARE t text;cols text;BEGIN
 FOREACH t IN ARRAY ARRAY['feed_posts','feed_comments','feed_likes','feed_poll_votes','unified_notifications'] LOOP
  EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,anon,authenticated',t);
  SELECT string_agg(quote_ident(attname),',') INTO cols FROM pg_attribute WHERE attrelid=format('public.%I',t)::regclass AND attnum>0 AND NOT attisdropped;
  EXECUTE format('REVOKE SELECT(%s),INSERT(%s),UPDATE(%s),REFERENCES(%s) ON public.%I FROM PUBLIC,anon,authenticated',cols,cols,cols,cols,t);
 END LOOP;
END $$;
CREATE FUNCTION ayuzee_private.community_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT ayuzee_private.rbac_server() THEN RAISE EXCEPTION 'Trusted community operator required' USING ERRCODE='42501';END IF;
 IF p_action<>'moderator' OR p_payload IS NULL OR jsonb_typeof(p_payload)<>'object' OR pg_column_size(p_payload)>2000 OR p_payload-ARRAY['user_id','workspace','audiences','active','expires_at','reason']<>'{}'::jsonb OR jsonb_typeof(p_payload->'active') IS DISTINCT FROM 'boolean' OR jsonb_typeof(p_payload->'audiences') IS DISTINCT FROM 'array' OR length(trim(COALESCE(p_payload->>'reason',''))) NOT BETWEEN 10 AND 500 OR NOT EXISTS(SELECT 1 FROM public.user_roles WHERE user_id=(p_payload->>'user_id')::uuid AND role::text=p_payload->>'workspace') THEN RAISE EXCEPTION 'Explicit moderator assignment required' USING ERRCODE='22023';END IF;
 INSERT INTO ayuzee_private.community_moderators(user_id,workspace,audiences,active,expires_at)VALUES((p_payload->>'user_id')::uuid,p_payload->>'workspace',ARRAY(SELECT jsonb_array_elements_text(p_payload->'audiences')),(p_payload->>'active')::boolean,(p_payload->>'expires_at')::timestamptz)ON CONFLICT(user_id,workspace)DO UPDATE SET audiences=EXCLUDED.audiences,active=EXCLUDED.active,expires_at=EXCLUDED.expires_at;
 INSERT INTO ayuzee_authority.audit(action,target_id,reason)VALUES('community_moderator',(p_payload->>'user_id')::uuid,trim(p_payload->>'reason'));RETURN jsonb_build_object('saved',true);
END $$;
CREATE FUNCTION public.community_portal_worker(p_action text,p_payload jsonb) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$SELECT ayuzee_private.community_worker(p_action,p_payload)$$;
REVOKE ALL ON FUNCTION ayuzee_private.community_actor(text),ayuzee_private.community_mod_audiences(text),ayuzee_private.community_lock_actor(text),ayuzee_private.community_doctor(),ayuzee_private.community_can_read(uuid),ayuzee_private.community_worker(text,jsonb),public.community_portal_worker(text,jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION ayuzee_private.community_worker(text,jsonb),public.community_portal_worker(text,jsonb) TO service_role;
NOTIFY pgrst,'reload schema';
COMMIT;
