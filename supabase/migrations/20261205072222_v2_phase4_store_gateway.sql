-- Phase 4 delegates Store operations to the existing, scoped implementation.
-- Only the origin gateway can invoke this RPC after validating the user's JWT.
create function public.phase4_store_manage(actor_user_id uuid, actor_session_id uuid, operation text, args jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.phase4_require_admin_actor(actor_user_id, actor_session_id);
  result jsonb;
  entity uuid;
begin
  if jsonb_typeof(args) is distinct from 'object' then
    raise exception 'Invalid store command' using errcode = '22023';
  end if;
  perform set_config('request.jwt.claims', jsonb_build_object(
    'sub', actor, 'session_id', actor_session_id, 'role', 'authenticated',
    'aal', 'aal2', 'amr', jsonb_build_array(jsonb_build_object('method', 'totp'))
  )::text, true);

  case operation
    when 'admin_overview' then
      return private.phase3_store_admin_overview();
    when 'admin_product_save' then
      result := to_jsonb(private.phase3_store_admin_product_save((args->>'product_id')::uuid, args->'details'));
    when 'admin_variant_save' then
      result := to_jsonb(private.phase3_store_admin_variant_save((args->>'product_id')::uuid, (args->>'variant_id')::uuid, args->'details'));
    when 'admin_publish' then
      perform private.phase3_store_admin_publish((args->>'product_id')::uuid, (args->>'published')::boolean);
    when 'admin_batch_receive' then
      result := to_jsonb(private.phase3_store_admin_batch_receive((args->>'variant_id')::uuid, (args->>'warehouse_id')::uuid, args->'details'));
    when 'admin_batch_adjust' then
      perform private.phase3_store_admin_batch_adjust((args->>'batch_id')::uuid, (args->>'delta')::integer, args->>'reason');
      entity := (args->>'batch_id')::uuid;
    when 'admin_batch_status' then
      perform private.phase3_store_admin_batch_status((args->>'batch_id')::uuid, args->>'status_name');
    else
      raise exception 'Unknown store command' using errcode = '22023';
  end case;
  if operation in ('admin_batch_receive', 'admin_batch_adjust') then
    insert into private.audit_log(actor_user_id, action, entity_type, entity_id)
    values (actor, 'phase4_store_' || operation, 'store_batch', coalesce(entity, (result #>> '{}')::uuid));
  end if;
  return result;
end;
$$;

revoke all on function public.phase4_store_manage(uuid, uuid, text, jsonb) from public, anon, authenticated, service_role;
grant execute on function public.phase4_store_manage(uuid, uuid, text, jsonb) to service_role;
