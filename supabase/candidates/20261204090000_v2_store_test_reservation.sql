-- Keep test-provider constraints out of the provider-independent reservation.
-- An exception here rolls back every stock hold created by this call.
create function private.phase3_store_test_reserve(address_id uuid, idempotency_key uuid, quote_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  placed jsonb := private.phase3_store_reserve(address_id, idempotency_key, quote_token);
begin
  if placed->>'status' = 'pending_payment' and
    ((placed->>'currency') is distinct from 'INR'
      or (placed->>'totalMinor')::bigint < 100
      or ((placed->>'expiresAt')::timestamptz - (placed->>'createdAt')::timestamptz) <= interval '15 minutes') then
    raise exception 'Sandbox checkout requires at least one rupee and a test hold of at least 16 minutes' using errcode = '23514';
  end if;
  return placed;
end;
$$;

create function public.phase3_store_test_reserve(address_id uuid, idempotency_key uuid, quote_token text)
returns jsonb language sql volatile security invoker set search_path = '' as $$
  select private.phase3_store_test_reserve(address_id, idempotency_key, quote_token);
$$;

revoke all on function public.phase3_store_test_reserve(uuid, uuid, text),
  private.phase3_store_test_reserve(uuid, uuid, text) from public, anon, authenticated, service_role;
grant execute on function public.phase3_store_test_reserve(uuid, uuid, text),
  private.phase3_store_test_reserve(uuid, uuid, text) to authenticated;
