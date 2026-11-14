-- Forward candidate for the local lifecycle version of the community RPC.
BEGIN;
CREATE FUNCTION ayuzee_private.community_page(p_result jsonb, p_key text)
RETURNS jsonb LANGUAGE sql IMMUTABLE SET search_path='' AS $$
  SELECT jsonb_build_object(
    p_key, COALESCE((SELECT jsonb_agg(item ORDER BY ordinal)
      FROM jsonb_array_elements(p_result->p_key) WITH ORDINALITY AS rows(item,ordinal)
      WHERE ordinal<=50), '[]'::jsonb),
    'nextCursor', CASE WHEN jsonb_array_length(p_result->p_key)>50 THEN
      jsonb_build_object('id',p_result->p_key->49->>'id','createdAt',p_result->p_key->49->>'createdAt')
      ELSE NULL END
  )
$$;
REVOKE ALL ON FUNCTION ayuzee_private.community_page(jsonb,text) FROM PUBLIC,anon,authenticated,service_role;
CREATE INDEX community_comment_cursor ON public.feed_comments(post_id,created_at,id);
CREATE INDEX community_notification_cursor ON public.unified_notifications(user_id,created_at DESC,id DESC)
  WHERE source_module='beyond' AND NOT is_dismissed;

DO $patch$
DECLARE
  predecessor text;
  updated text;
BEGIN
  SELECT prosrc INTO predecessor FROM pg_proc WHERE oid='ayuzee_private.community_portal(text,jsonb)'::regprocedure;
  IF md5(predecessor) IS DISTINCT FROM '9297fd19633418b793ced423296819d2' THEN
    RAISE EXCEPTION 'Community lifecycle predecessor changed';
  END IF;
  updated:=replace(predecessor,'mod_audiences text[];','mod_audiences text[]; cursor_time timestamptz; cursor_id uuid;');
  updated:=replace(updated,$old$ IF p_action='feed' THEN$old$,$new$
  IF NOT w=ANY(ayuzee_identity.effective_roles(u)) THEN
    RAISE EXCEPTION 'Effective community role required' USING ERRCODE='42501';
  END IF;
  IF p_action IN('comments','notifications','reports') THEN
    IF jsonb_typeof(p_payload) IS DISTINCT FROM 'object' OR
       ((p_payload->>'after_id') IS NULL)<>(p_payload->>'after_created_at' IS NULL) THEN
      RAISE EXCEPTION 'Complete community cursor required' USING ERRCODE='22023';
    END IF;
    cursor_time:=(p_payload->>'after_created_at')::timestamptz;
    cursor_id:=(p_payload->>'after_id')::uuid;
  END IF;
  IF p_action='feed' THEN$new$);
  updated:=replace(updated,$old$   ORDER BY created_at DESC,id DESC LIMIT 50
  ) notes;
  RETURN result;$old$,$new$   AND (cursor_id IS NULL OR (created_at,id)<(cursor_time,cursor_id))
   ORDER BY created_at DESC,id DESC LIMIT 51
  ) notes;
  RETURN ayuzee_private.community_page(result,'notifications');$new$);
  updated:=replace(updated,$old$ORDER BY r.created_at,r.id LIMIT 50
   ) reports; RETURN result;$old$,$new$AND (cursor_id IS NULL OR (r.created_at,r.id)>(cursor_time,cursor_id))
    ORDER BY r.created_at,r.id LIMIT 51
   ) reports; RETURN ayuzee_private.community_page(result,'reports');$new$);
  updated:=replace(updated,$old$FROM public.feed_comments WHERE post_id=target ORDER BY created_at,id LIMIT 50
  ) comments; RETURN result;$old$,$new$FROM public.feed_comments WHERE post_id=target
   AND (cursor_id IS NULL OR (created_at,id)>(cursor_time,cursor_id))
   ORDER BY created_at,id LIMIT 51
  ) comments; RETURN ayuzee_private.community_page(result,'comments');$new$);
  IF position(' LIMIT 50' in updated)>0 OR position('Effective community role required' in updated)=0 THEN
    RAISE EXCEPTION 'Community pagination transformation incomplete';
  END IF;
  EXECUTE format($ddl$
    CREATE OR REPLACE FUNCTION ayuzee_private.community_portal(p_action text,p_payload jsonb)
    RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' SET lock_timeout='5s'
    AS %L
  $ddl$,updated);
END $patch$;
COMMIT;
