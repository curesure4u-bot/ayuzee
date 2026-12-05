-- Internal settlement recording. Callers must verify the gateway result before invoking these service-only RPCs.
alter table private.phase3_store_orders
  add unique (id, total_minor, currency),
  drop constraint phase3_store_orders_status_check,
  add check (status in ('pending_payment','expired','cancelled','confirmed','review_required'));

alter table private.phase3_store_order_history
  drop constraint phase3_store_order_history_status_check,
  add check (status in ('pending_payment','expired','cancelled','confirmed','review_required'));

alter table private.phase3_store_batch_movements add column committed_delta integer not null default 0;

create table private.phase3_store_payment_attempts (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null,
  provider text not null check (provider ~ '^[a-z][a-z0-9_-]{1,31}$'),
  provider_order_reference text not null check (length(btrim(provider_order_reference)) between 1 and 200),
  amount_minor bigint not null check (amount_minor >= 0),
  currency text not null check (currency = 'INR'),
  created_at timestamptz not null default clock_timestamp(),
  foreign key (order_id, amount_minor, currency) references private.phase3_store_orders(id, total_minor, currency)
    on delete restrict,
  unique (provider, provider_order_reference),
  unique (id, order_id, provider)
);
create index phase3_store_payment_attempts_order_idx on private.phase3_store_payment_attempts(order_id);

create table private.phase3_store_payment_captures (
  id uuid primary key default gen_random_uuid(),
  attempt_id uuid not null,
  order_id uuid not null,
  provider text not null,
  provider_capture_reference text not null check (length(btrim(provider_capture_reference)) between 1 and 200),
  amount_minor bigint not null check (amount_minor >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  status text not null check (status in ('applied','review_required')),
  review_reason text check (review_reason in ('late_capture','amount_or_currency_mismatch','hold_not_eligible','duplicate_capture')),
  recorded_at timestamptz not null default clock_timestamp(),
  foreign key (attempt_id, order_id, provider) references private.phase3_store_payment_attempts(id, order_id, provider)
    on delete restrict,
  unique (provider, provider_capture_reference),
  unique (id, provider),
  check ((status = 'review_required') = (review_reason is not null))
);
create index phase3_store_payment_captures_attempt_idx on private.phase3_store_payment_captures(attempt_id, order_id, provider);
create unique index phase3_store_payment_single_applied_idx
  on private.phase3_store_payment_captures(order_id) where status = 'applied';

create table private.phase3_store_payment_events (
  provider text not null,
  provider_event_reference text not null check (length(btrim(provider_event_reference)) between 1 and 200),
  capture_id uuid not null,
  recorded_at timestamptz not null default clock_timestamp(),
  primary key (provider, provider_event_reference),
  foreign key (capture_id, provider) references private.phase3_store_payment_captures(id, provider) on delete restrict
);
create index phase3_store_payment_events_capture_idx on private.phase3_store_payment_events(capture_id, provider);

alter table private.phase3_store_payment_attempts enable row level security;
alter table private.phase3_store_payment_captures enable row level security;
alter table private.phase3_store_payment_events enable row level security;
revoke all on private.phase3_store_payment_attempts, private.phase3_store_payment_captures,
  private.phase3_store_payment_events from public, anon, authenticated, service_role;

comment on table private.phase3_store_payment_events is
  'Verified provider event references only. No credentials, raw webhook payloads or payment card data.';

create function public.phase3_store_register_payment(order_id uuid, provider_name text, provider_order_reference text,
  amount_minor bigint, currency_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  target_order private.phase3_store_orders%rowtype;
  existing private.phase3_store_payment_attempts%rowtype;
  saved uuid;
begin
  if order_id is null or amount_minor is null or amount_minor < 0 or currency_code is distinct from 'INR'
    or coalesce(provider_name,'') !~ '^[a-z][a-z0-9_-]{1,31}$'
    or length(btrim(coalesce(provider_order_reference,''))) not between 1 and 200 then
    raise exception 'Invalid payment attempt reference' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(403235, 1);
  select a.* into existing from private.phase3_store_payment_attempts a
    where a.provider = provider_name and a.provider_order_reference = phase3_store_register_payment.provider_order_reference;
  if found then
    if (existing.order_id, existing.amount_minor, existing.currency) is distinct from (order_id, amount_minor, currency_code) then
      raise exception 'Payment attempt reference was already used' using errcode = '23514';
    end if;
    return existing.id;
  end if;

  select o.* into target_order from private.phase3_store_orders o where o.id = order_id for update;
  if not found or target_order.status <> 'pending_payment' or target_order.expires_at <= clock_timestamp()
    or target_order.total_minor <> amount_minor or target_order.currency <> currency_code then
    raise exception 'A valid order and matching payment amount are required' using errcode = '23514';
  end if;

  insert into private.phase3_store_payment_attempts(order_id, provider, provider_order_reference, amount_minor, currency)
    values(order_id, provider_name, provider_order_reference, amount_minor, currency_code)
    returning id into saved;
  return saved;
end;
$$;

create function private.phase3_store_capture_result(c private.phase3_store_payment_captures)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', (c).id, 'orderId', (c).order_id, 'status', (c).status, 'reason', (c).review_reason
  ));
$$;

create function public.phase3_store_record_capture(provider_name text, provider_order_reference text,
  provider_capture_reference text, provider_event_reference text, amount_minor bigint, currency_code text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  attempt private.phase3_store_payment_attempts%rowtype;
  target_order private.phase3_store_orders%rowtype;
  captured private.phase3_store_payment_captures%rowtype;
  existing_event_capture uuid;
  reason text;
  allocation record;
begin
  if amount_minor is null or amount_minor < 0 or coalesce(currency_code,'') !~ '^[A-Z]{3}$'
    or coalesce(provider_name,'') !~ '^[a-z][a-z0-9_-]{1,31}$'
    or length(btrim(coalesce(provider_order_reference,''))) not between 1 and 200
    or length(btrim(coalesce(provider_capture_reference,''))) not between 1 and 200
    or length(btrim(coalesce(provider_event_reference,''))) not between 1 and 200 then
    raise exception 'Invalid verified capture reference' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(403235, 1);
  select a.* into attempt from private.phase3_store_payment_attempts a
    where a.provider = provider_name and a.provider_order_reference = phase3_store_record_capture.provider_order_reference;
  if not found then raise exception 'No matching store payment attempt' using errcode = '23514'; end if;

  select e.capture_id into existing_event_capture from private.phase3_store_payment_events e
    where e.provider = provider_name and e.provider_event_reference = phase3_store_record_capture.provider_event_reference;
  select c.* into captured from private.phase3_store_payment_captures c
    where c.provider = provider_name and c.provider_capture_reference = phase3_store_record_capture.provider_capture_reference;
  if existing_event_capture is not null and captured.id is distinct from existing_event_capture then
    raise exception 'Verified event reference conflicts with the recorded capture' using errcode = '23514';
  end if;
  if captured.id is not null then
    if (captured.attempt_id, captured.amount_minor, captured.currency) is distinct from (attempt.id, amount_minor, currency_code) then
      raise exception 'Verified capture reference conflicts with the recorded result' using errcode = '23514';
    end if;
    insert into private.phase3_store_payment_events(provider, provider_event_reference, capture_id)
      values(provider_name, provider_event_reference, captured.id)
      on conflict on constraint phase3_store_payment_events_pkey do nothing;
    return private.phase3_store_capture_result(captured);
  end if;

  select o.* into strict target_order from private.phase3_store_orders o where o.id = attempt.order_id for update;
  if target_order.status = 'confirmed' then
    reason := 'duplicate_capture';
  elsif target_order.status <> 'pending_payment' or target_order.expires_at <= clock_timestamp() then
    reason := 'late_capture';
  elsif attempt.amount_minor <> amount_minor or attempt.currency <> currency_code then
    reason := 'amount_or_currency_mismatch';
  end if;

  if reason is null then
    -- Recheck current eligibility without rewriting the customer's agreed price snapshot.
    perform 1 from private.phase3_store_order_items i
      join private.phase3_store_variants v on v.id = i.variant_id
      join private.phase3_store_products p on p.id = v.product_id
      where i.order_id = target_order.id order by v.id for share of v, p;
    perform 1 from private.phase3_store_order_items i
      join private.phase3_store_allocations a on a.order_item_id = i.id
      join private.phase3_store_batches b on b.id = a.batch_id
      join private.phase3_store_warehouses w on w.id = b.warehouse_id
      where i.order_id = target_order.id order by b.id for update of b for share of w;

    if not exists (select 1 from private.phase3_store_order_items i where i.order_id = target_order.id)
      or exists (
        select 1 from private.phase3_store_order_items i
        join private.phase3_store_variants v on v.id = i.variant_id
        join private.phase3_store_products p on p.id = v.product_id
        where i.order_id = target_order.id and (
          not v.active or p.review_status <> 'approved' or p.reviewed_at > now()
          or p.publication_status <> 'published' or p.purchase_eligibility <> 'general_sale'
          or (select coalesce(sum(a.quantity), 0) from private.phase3_store_allocations a
            where a.order_item_id = i.id and a.status = 'held') <> i.quantity
        )
      ) or exists (
        select 1 from private.phase3_store_order_items i
        join private.phase3_store_allocations a on a.order_item_id = i.id and a.status = 'held'
        join private.phase3_store_batches b on b.id = a.batch_id
        join private.phase3_store_warehouses w on w.id = b.warehouse_id
        join private.phase3_store_variants v on v.id = a.variant_id
        where i.order_id = target_order.id and (
          not w.active or b.status <> 'sellable' or b.reserved < a.quantity
          or v.min_shelf_life_days is null
          or b.expires_on - (clock_timestamp() at time zone 'Asia/Kolkata')::date <= 0
          or b.expires_on - (clock_timestamp() at time zone 'Asia/Kolkata')::date < v.min_shelf_life_days
        )
      ) then
      reason := 'hold_not_eligible';
    end if;
  end if;

  if reason is null then
    update private.phase3_store_orders o set status = 'confirmed'
    where o.id = target_order.id and o.status = 'pending_payment' and o.expires_at > clock_timestamp();
    if not found then reason := 'late_capture'; end if;
  end if;

  if reason is null then
    for allocation in select a.batch_id, sum(a.quantity)::integer as quantity
      from private.phase3_store_allocations a join private.phase3_store_order_items i on i.id = a.order_item_id
      where i.order_id = target_order.id and a.status = 'held' group by a.batch_id order by a.batch_id
    loop
      update private.phase3_store_batches b set reserved = b.reserved - allocation.quantity,
        committed = b.committed + allocation.quantity
      where b.id = allocation.batch_id and b.reserved >= allocation.quantity;
      if not found then raise exception 'Reservation accounting is inconsistent' using errcode = '23514'; end if;
      insert into private.phase3_store_batch_movements(batch_id, order_id, reserved_delta, committed_delta, reason)
        values(allocation.batch_id, target_order.id, -allocation.quantity, allocation.quantity, 'verified_checkout_capture');
    end loop;
    update private.phase3_store_allocations a set status = 'committed'
    where a.status = 'held' and exists (select 1 from private.phase3_store_order_items i
      where i.id = a.order_item_id and i.order_id = target_order.id);
    insert into private.phase3_store_order_history(order_id, status) values(target_order.id, 'confirmed');
  elsif target_order.status <> 'confirmed' then
    if target_order.status = 'pending_payment' then
      perform private.phase3_store_release_order(target_order.id,
        case when target_order.expires_at <= clock_timestamp() then 'expired' else 'cancelled' end, null);
    end if;
    update private.phase3_store_orders o set status = 'review_required'
      where o.id = target_order.id and o.status in ('expired','cancelled');
    if found then insert into private.phase3_store_order_history(order_id,status) values(target_order.id,'review_required'); end if;
  end if;

  insert into private.phase3_store_payment_captures(attempt_id, order_id, provider, provider_capture_reference,
    amount_minor, currency, status, review_reason)
  values(attempt.id, target_order.id, provider_name, provider_capture_reference, amount_minor, currency_code,
    case when reason is null then 'applied' else 'review_required' end, reason)
  returning * into captured;
  insert into private.phase3_store_payment_events(provider, provider_event_reference, capture_id)
    values(provider_name, provider_event_reference, captured.id);
  return private.phase3_store_capture_result(captured);
end;
$$;

revoke all on function public.phase3_store_register_payment(uuid, text, text, bigint, text),
  public.phase3_store_record_capture(text, text, text, text, bigint, text),
  private.phase3_store_capture_result(private.phase3_store_payment_captures) from public, anon, authenticated, service_role;
grant execute on function public.phase3_store_register_payment(uuid, text, text, bigint, text),
  public.phase3_store_record_capture(text, text, text, text, bigint, text) to service_role;

create function private.phase3_store_payments()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  customer uuid := private.phase3_store_customer();
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', item.id, 'orderId', item.order_id, 'reference', item.id, 'amountMinor', item.amount_minor,
      'currency', item.currency, 'status', item.status, 'createdAt', item.created_at
    ) order by item.created_at desc, item.id)
    from (
      select entry.* from (
        select c.id, c.order_id, c.amount_minor, c.currency, c.recorded_at as created_at,
          case when c.status = 'applied' then 'verified' else 'review_required' end as status
        from private.phase3_store_payment_captures c
        join private.phase3_store_orders o on o.id = c.order_id
        where o.customer_id = customer
        union all
        select a.id, a.order_id, a.amount_minor, a.currency, a.created_at,
          case o.status when 'pending_payment' then 'pending' when 'expired' then 'expired'
            when 'cancelled' then 'cancelled' else 'unverified' end
        from private.phase3_store_payment_attempts a
        join private.phase3_store_orders o on o.id = a.order_id
        where o.customer_id = customer
          and not exists (select 1 from private.phase3_store_payment_captures c where c.attempt_id = a.id)
      ) entry
      order by entry.created_at desc, entry.id limit 40
    ) item
  ), '[]'::jsonb);
end;
$$;

create function public.phase3_store_payments()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.phase3_store_payments();
$$;

revoke all on function public.phase3_store_payments(), private.phase3_store_payments()
from public, anon, authenticated, service_role;
grant execute on function public.phase3_store_payments(), private.phase3_store_payments() to authenticated;
