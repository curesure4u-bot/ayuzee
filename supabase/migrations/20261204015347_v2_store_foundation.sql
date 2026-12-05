-- Commerce is an independent capability on the existing confirmed Ayuzee identity.
create table private.phase3_store_customers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete restrict,
  account_status text not null default 'active' check (account_status in ('active', 'suspended', 'closed')),
  created_at timestamptz not null default now()
);

create table private.phase3_store_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 120),
  name text not null check (length(btrim(name)) between 1 and 200),
  description text not null check (length(btrim(description)) between 1 and 8000),
  ingredients text,
  precautions text,
  brand text not null check (length(btrim(brand)) between 1 and 160),
  manufacturer text not null check (length(btrim(manufacturer)) between 1 and 160),
  category text not null check (length(btrim(category)) between 1 and 120),
  formulation text not null check (length(btrim(formulation)) between 1 and 120),
  image text check (image ~ '^/(images|assets)/[A-Za-z0-9_-][A-Za-z0-9_./-]*$' and image !~ '(/\.\.?/|//)'),
  purchase_eligibility text not null default 'pending'
    check (purchase_eligibility in ('pending','general_sale','prescription_required','manual_verification','restricted','unavailable')),
  review_status text not null default 'pending' check (review_status in ('pending','approved','revoked')),
  reviewed_at timestamptz,
  reviewed_by uuid references public.profiles(id) on delete restrict,
  publication_status text not null default 'draft' check (publication_status in ('draft','published','archived')),
  featured boolean not null default false,
  check ((reviewed_at is null) = (reviewed_by is null)),
  check (review_status <> 'approved' or reviewed_at is not null),
  check (publication_status <> 'published' or (review_status = 'approved' and purchase_eligibility <> 'pending'))
);

create table private.phase3_store_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references private.phase3_store_products(id) on delete restrict,
  sku text not null unique check (length(btrim(sku)) between 1 and 120),
  pack_size text not null check (length(btrim(pack_size)) between 1 and 120),
  price_minor bigint not null check (price_minor between 0 and 1000000000000),
  currency text not null default 'INR' check (currency = 'INR'),
  active boolean not null default false,
  max_order_quantity integer not null default 20 check (max_order_quantity between 1 and 20),
  min_shelf_life_days integer check (min_shelf_life_days >= 0)
);
create index phase3_store_variants_product_idx on private.phase3_store_variants(product_id);

create table private.phase3_store_warehouses (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(btrim(name)) between 1 and 160),
  active boolean not null default false
);

create table private.phase3_store_batches (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references private.phase3_store_variants(id) on delete restrict,
  warehouse_id uuid not null references private.phase3_store_warehouses(id) on delete restrict,
  batch_number text not null check (length(btrim(batch_number)) between 1 and 120),
  manufactured_on date,
  expires_on date not null check (isfinite(expires_on)),
  status text not null default 'quarantined' check (status in ('sellable','quarantined','damaged','recalled')),
  on_hand integer not null default 0 check (on_hand >= 0),
  reserved integer not null default 0 check (reserved >= 0),
  committed integer not null default 0 check (committed >= 0),
  unique (warehouse_id, variant_id, batch_number),
  unique (id, variant_id),
  check (manufactured_on is null or (isfinite(manufactured_on) and manufactured_on < expires_on)),
  check (reserved::bigint + committed <= on_hand)
);
create index phase3_store_batches_fefo_idx on private.phase3_store_batches(variant_id, expires_on, id)
  where status = 'sellable';

create table private.phase3_store_addresses (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references private.phase3_store_customers(id) on delete restrict,
  recipient_name text not null check (length(btrim(recipient_name)) between 1 and 160),
  phone text not null check (phone ~ '^[+0-9][0-9 ()-]{6,24}$'),
  line1 text not null check (length(btrim(line1)) between 1 and 200),
  line2 text check (length(line2) <= 200),
  locality text check (length(locality) <= 120),
  city text not null check (length(btrim(city)) between 1 and 120),
  state text not null check (length(btrim(state)) between 1 and 120),
  postal_code text not null check (postal_code ~ '^[A-Z0-9][A-Z0-9 -]{1,15}$'),
  country text not null check (country ~ '^[A-Z]{2}$'),
  instructions text check (length(instructions) <= 500),
  is_default boolean not null default false,
  created_at timestamptz not null default now()
);
create index phase3_store_addresses_owner_idx on private.phase3_store_addresses(customer_id);
create unique index phase3_store_addresses_default_idx on private.phase3_store_addresses(customer_id) where is_default;

create table private.phase3_store_cart_items (
  customer_id uuid not null references private.phase3_store_customers(id) on delete restrict,
  variant_id uuid not null references private.phase3_store_variants(id) on delete restrict,
  quantity integer not null check (quantity between 1 and 20),
  created_at timestamptz not null default now(),
  primary key(customer_id, variant_id)
);

create table private.phase3_store_cart_merges (
  idempotency_key uuid primary key,
  customer_id uuid not null references private.phase3_store_customers(id) on delete restrict,
  request_items jsonb not null,
  merge_issues jsonb not null,
  created_at timestamptz not null default now()
);

create table private.phase3_store_wishlist_items (
  customer_id uuid not null references private.phase3_store_customers(id) on delete restrict,
  variant_id uuid not null references private.phase3_store_variants(id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key(customer_id, variant_id)
);

create table private.phase3_store_checkout_config (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false,
  hold_minutes smallint not null check (hold_minutes between 1 and 60),
  prices_include_tax boolean not null,
  approval_reference text not null check (length(btrim(approval_reference)) between 1 and 200)
);

create table private.phase3_store_delivery_rules (
  country text not null check (country ~ '^[A-Z]{2}$'),
  postal_code text not null check (postal_code ~ '^[A-Z0-9][A-Z0-9 -]{1,15}$'),
  delivery_minor bigint not null check (delivery_minor between 0 and 1000000000000),
  active boolean not null default false,
  primary key(country, postal_code)
);

create table private.phase3_store_orders (
  id uuid primary key default gen_random_uuid(),
  reference uuid not null unique default gen_random_uuid(),
  customer_id uuid not null references private.phase3_store_customers(id) on delete restrict,
  checkout_key uuid not null,
  address_id uuid not null,
  quote_token text not null,
  address_snapshot jsonb not null check (jsonb_typeof(address_snapshot) = 'object'),
  subtotal_minor bigint not null check (subtotal_minor >= 0),
  delivery_minor bigint not null check (delivery_minor >= 0),
  total_minor bigint generated always as (subtotal_minor + delivery_minor) stored,
  currency text not null check (currency = 'INR'),
  status text not null default 'pending_payment' check (status in ('pending_payment','expired','cancelled')),
  created_at timestamptz not null default clock_timestamp(),
  expires_at timestamptz not null,
  unique(customer_id, checkout_key),
  check (expires_at > created_at)
);
create index phase3_store_orders_owner_idx on private.phase3_store_orders(customer_id, created_at desc);
create index phase3_store_orders_expiry_idx on private.phase3_store_orders(expires_at) where status = 'pending_payment';
create unique index phase3_store_orders_pending_owner_idx on private.phase3_store_orders(customer_id)
  where status = 'pending_payment';

create table private.phase3_store_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references private.phase3_store_orders(id) on delete restrict,
  variant_id uuid not null references private.phase3_store_variants(id) on delete restrict,
  product_name text not null,
  pack_size text not null,
  price_minor bigint not null check (price_minor >= 0),
  quantity integer not null check (quantity between 1 and 20),
  unique(order_id, variant_id),
  unique(id, variant_id)
);

create table private.phase3_store_allocations (
  order_item_id uuid not null,
  variant_id uuid not null,
  batch_id uuid not null,
  quantity integer not null check (quantity > 0),
  status text not null default 'held' check (status in ('held','released','committed')),
  primary key(order_item_id, batch_id),
  foreign key(order_item_id, variant_id) references private.phase3_store_order_items(id, variant_id) on delete restrict,
  foreign key(batch_id, variant_id) references private.phase3_store_batches(id, variant_id) on delete restrict
);
create index phase3_store_allocations_batch_idx on private.phase3_store_allocations(batch_id);

create table private.phase3_store_batch_movements (
  id bigint generated always as identity primary key,
  batch_id uuid not null references private.phase3_store_batches(id) on delete restrict,
  order_id uuid references private.phase3_store_orders(id) on delete restrict,
  actor_id uuid references public.profiles(id) on delete restrict,
  on_hand_delta integer not null default 0,
  reserved_delta integer not null default 0,
  reason text not null check (length(btrim(reason)) between 1 and 500),
  created_at timestamptz not null default clock_timestamp(),
  check (on_hand_delta <> 0 or reserved_delta <> 0)
);
create index phase3_store_batch_movements_batch_idx on private.phase3_store_batch_movements(batch_id, id);

create table private.phase3_store_order_history (
  id bigint generated always as identity primary key,
  order_id uuid not null references private.phase3_store_orders(id) on delete restrict,
  status text not null check (status in ('pending_payment','expired','cancelled')),
  actor_id uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default clock_timestamp()
);
create index phase3_store_order_history_order_idx on private.phase3_store_order_history(order_id, id);

do $$
declare
  target text;
begin
  foreach target in array array[
    'customers','products','variants','warehouses','batches','addresses','cart_items','cart_merges',
    'wishlist_items','checkout_config','delivery_rules','orders','order_items','allocations','batch_movements','order_history'
  ] loop
    execute format('alter table private.%I enable row level security', 'phase3_store_' || target);
    execute format('revoke all on private.%I from public, anon, authenticated, service_role', 'phase3_store_' || target);
  end loop;
end;
$$;

-- Trusted catalogue reviewers and deployment operators retain the provenance and policy setup responsibilities.
grant select, insert, update on private.phase3_store_products, private.phase3_store_variants,
  private.phase3_store_warehouses, private.phase3_store_checkout_config, private.phase3_store_delivery_rules to service_role;

create function private.phase3_store_identity()
returns uuid language sql stable security definer set search_path = '' as $$
  select u.id from auth.users u
  join auth.sessions s on s.user_id = u.id
    and s.id = case when pg_input_is_valid(auth.jwt() ->> 'session_id', 'uuid') then (auth.jwt() ->> 'session_id')::uuid end
  left join public.profiles p on p.id = u.id
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null and u.deleted_at is null
    and not u.is_anonymous and (u.banned_until is null or u.banned_until <= now())
    and (s.not_after is null or s.not_after > now())
    and (p.id is null or p.account_status = 'active')
    and ((auth.jwt() ->> 'aal') = 'aal2' or not exists (
      select 1 from auth.mfa_factors f where f.user_id = u.id and f.factor_type = 'totp' and f.status = 'verified'
    ));
$$;

create function private.phase3_store_customer(require_account boolean default true)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare
  customer uuid;
begin
  select c.id into customer from private.phase3_store_customers c
    where c.user_id = (select private.phase3_store_identity()) and c.account_status = 'active';
  if customer is null and require_account then
    raise exception 'Store account is unavailable' using errcode = '42501';
  end if;
  return customer;
end;
$$;

create function private.phase3_store_account()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', c.id, 'name', p.display_name)
  from private.phase3_store_customers c join public.profiles p on p.id = c.user_id
  where c.id = (select private.phase3_store_customer(false));
$$;

create function private.phase3_store_enable(name text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.phase3_store_identity();
begin
  if actor is null then raise exception 'Verified account required' using errcode = '42501'; end if;
  if length(btrim(coalesce(name, ''))) not between 1 and 120
    and not exists (select 1 from public.profiles p where p.id = actor) then
    raise exception 'Enter your name to create a store account' using errcode = '22023';
  end if;

  if not exists (select 1 from public.profiles p where p.id = actor) then
    insert into public.profiles(id, display_name) values(actor, btrim(name)) on conflict (id) do nothing;
  end if;
  if private.phase3_store_identity() is distinct from actor then
    raise exception 'Verified account required' using errcode = '42501';
  end if;
  insert into private.phase3_store_customers(user_id) values(actor) on conflict (user_id) do nothing;
  perform private.phase3_store_customer();
  return private.phase3_store_account();
end;
$$;

create function private.phase3_store_sellable_units(variant uuid, min_days integer)
returns bigint language sql stable security invoker set search_path = '' as $$
  select coalesce(sum(b.on_hand::bigint - b.reserved - b.committed), 0)
  from private.phase3_store_batches b join private.phase3_store_warehouses w on w.id = b.warehouse_id
  where b.variant_id = variant and w.active and b.status = 'sellable'
    and b.expires_on - (now() at time zone 'Asia/Kolkata')::date > 0
    and b.expires_on - (now() at time zone 'Asia/Kolkata')::date >= min_days;
$$;

create view private.phase3_store_catalogue_rows with (security_invoker = true) as
select
  p.id, p.slug, p.name, p.category, v.id as variant_id, p.featured, v.max_order_quantity,
  p.purchase_eligibility,
  case when p.purchase_eligibility = 'general_sale'
    then private.phase3_store_sellable_units(v.id, v.min_shelf_life_days) else 0 end as sellable_units,
  jsonb_strip_nulls(jsonb_build_object(
    'id', p.id, 'slug', p.slug, 'name', p.name, 'description', p.description,
    'brand', p.brand, 'manufacturer', p.manufacturer, 'category', p.category,
    'formulation', p.formulation, 'ingredients', p.ingredients, 'precautions', p.precautions,
    'variantId', v.id, 'packSize', v.pack_size, 'priceMinor', v.price_minor, 'currency', v.currency,
    'image', p.image, 'purchaseEligibility', p.purchase_eligibility,
    'restricted', p.purchase_eligibility <> 'general_sale', 'featured', p.featured
  )) as product
from private.phase3_store_products p join private.phase3_store_variants v on v.product_id = p.id
where p.publication_status = 'published' and p.review_status = 'approved' and p.purchase_eligibility <> 'pending'
  and p.reviewed_at <= now() and v.active;
revoke all on private.phase3_store_catalogue_rows from public, anon, authenticated, service_role;

-- Anonymous users can execute this guarded projection without any privileges on the private schema.
create function public.phase3_store_catalogue(search_text text default null, category_name text default null,
  product_slug text default null, limit_count integer default 48, offset_count integer default 0,
  variant_ids uuid[] default null)
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(item.product || jsonb_build_object('available', item.sellable_units > 0)
    order by item.featured desc, item.name, item.variant_id), '[]'::jsonb)
  from (
    select r.* from private.phase3_store_catalogue_rows r
    where (search_text is null or strpos(lower(r.name), lower(left(btrim(search_text), 100))) > 0
      or strpos(lower(r.product->>'brand'), lower(left(btrim(search_text), 100))) > 0)
      and (category_name is null or lower(r.category) = lower(left(btrim(category_name), 120)))
      and (product_slug is null or r.slug = product_slug)
      and (variant_ids is null or (cardinality(variant_ids) <= 24 and r.variant_id = any(variant_ids)))
    order by r.featured desc, r.name, r.variant_id
    limit greatest(1, least(coalesce(limit_count, 48), 100))
    offset greatest(0, least(coalesce(offset_count, 0), 10000))
  ) item;
$$;

create function private.phase3_store_cart_data(customer uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('currency', 'INR', 'items', coalesce(jsonb_agg(jsonb_build_object(
    'variantId', item.variant_id, 'quantity', item.quantity,
    'product', catalogue.product || jsonb_build_object('available',
      catalogue.sellable_units >= item.quantity and catalogue.max_order_quantity >= item.quantity)
  ) order by item.created_at, item.variant_id), '[]'::jsonb))
  from private.phase3_store_cart_items item
  left join private.phase3_store_catalogue_rows catalogue on catalogue.variant_id = item.variant_id
  where item.customer_id = customer;
$$;

create function private.phase3_store_cart()
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.phase3_store_cart_data(private.phase3_store_customer());
$$;

create function private.phase3_store_cart_set(variant_id uuid, quantity integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  customer uuid := private.phase3_store_customer();
  catalogue record;
begin
  if variant_id is null or quantity is null or quantity not between 0 and 20 then
    raise exception 'Invalid cart quantity' using errcode = '22023';
  end if;
  perform 1 from private.phase3_store_customers c where c.id = customer for update;
  if quantity = 0 then
    delete from private.phase3_store_cart_items item
      where item.customer_id = customer and item.variant_id = phase3_store_cart_set.variant_id;
  else
    select r.max_order_quantity, r.sellable_units, r.purchase_eligibility into catalogue
      from private.phase3_store_catalogue_rows r where r.variant_id = phase3_store_cart_set.variant_id;
    if not found or catalogue.purchase_eligibility <> 'general_sale'
      or quantity > least(catalogue.max_order_quantity, catalogue.sellable_units) then
      raise exception 'Requested quantity is unavailable' using errcode = '23514';
    end if;
    if not exists (select 1 from private.phase3_store_cart_items item where item.customer_id = customer
      and item.variant_id = phase3_store_cart_set.variant_id)
      and (select count(*) from private.phase3_store_cart_items item where item.customer_id = customer) >= 24 then
      raise exception 'The cart has reached its item limit' using errcode = '23514';
    end if;
    insert into private.phase3_store_cart_items as item(customer_id, variant_id, quantity)
      values(customer, variant_id, quantity)
      on conflict on constraint phase3_store_cart_items_pkey do update set quantity = excluded.quantity;
  end if;
  return private.phase3_store_cart_data(customer);
end;
$$;

create function private.phase3_store_cart_merge_data(customer uuid, issues jsonb)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select private.phase3_store_cart_data(customer) || jsonb_build_object(
    'mergeIssues', issues,
    'adjustments', coalesce((
      select jsonb_agg(
        coalesce(r.name, 'A guest-cart item') || case issue->>'reason'
          when 'cart_limit' then ' could not be added because the cart is full.'
          else ' could not be added in the requested quantity.' end
      )
      from jsonb_array_elements(issues) issue
      left join private.phase3_store_catalogue_rows r on r.variant_id = (issue->>'variantId')::uuid
    ), '[]'::jsonb)
  );
$$;

create function private.phase3_store_cart_merge(items jsonb, idempotency_key uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  customer uuid := private.phase3_store_customer();
  previous private.phase3_store_cart_merges%rowtype;
  item record;
  catalogue record;
  issues jsonb := '[]'::jsonb;
  requested_items jsonb;
begin
  if idempotency_key is null or jsonb_typeof(items) is distinct from 'array' then
    raise exception 'Invalid guest cart' using errcode = '22023';
  end if;
  if jsonb_array_length(items) > 24 then
    raise exception 'Invalid guest cart' using errcode = '22023';
  end if;

  if exists (select 1 from jsonb_array_elements(items) e
    where jsonb_typeof(e) is distinct from 'object' or not coalesce(pg_input_is_valid(e->>'variantId', 'uuid'), false)
      or jsonb_typeof(e->'quantity') is distinct from 'number' or coalesce(e->>'quantity','') !~ '^([1-9]|1[0-9]|20)$')
  then raise exception 'Invalid guest cart item' using errcode = '22023'; end if;

  select coalesce(jsonb_agg(jsonb_build_object('variantId', e.variant, 'quantity', e.quantity) order by e.variant), '[]'::jsonb)
  into requested_items from (
    select (unpacked.payload->>'variantId')::uuid as variant,
      max((unpacked.payload->>'quantity')::integer) as quantity
    from jsonb_array_elements(items) unpacked(payload) group by 1
  ) e;
  if jsonb_array_length(requested_items) <> jsonb_array_length(items) then
    raise exception 'Duplicate guest cart item' using errcode = '22023';
  end if;

  perform 1 from private.phase3_store_customers c where c.id = customer for update;
  insert into private.phase3_store_cart_merges(idempotency_key, customer_id, request_items, merge_issues)
  values(idempotency_key, customer, requested_items, '[]'::jsonb)
  on conflict on constraint phase3_store_cart_merges_pkey do nothing;
  if not found then
    select m.* into previous from private.phase3_store_cart_merges m
      where m.idempotency_key = phase3_store_cart_merge.idempotency_key;
    if previous.customer_id is distinct from customer or previous.request_items is distinct from requested_items then
      raise exception 'This guest cart is no longer available to merge' using errcode = '23514';
    end if;
    return private.phase3_store_cart_merge_data(customer, previous.merge_issues);
  end if;

  for item in select (e->>'variantId')::uuid as variant, (e->>'quantity')::integer as quantity
    from jsonb_array_elements(requested_items) e loop
    select r.max_order_quantity, r.sellable_units, r.purchase_eligibility into catalogue
      from private.phase3_store_catalogue_rows r where r.variant_id = item.variant;
    if not found or catalogue.purchase_eligibility <> 'general_sale'
      or item.quantity > least(catalogue.max_order_quantity, catalogue.sellable_units) then
      issues := issues || jsonb_build_array(jsonb_build_object('variantId', item.variant, 'reason', 'unavailable'));
      continue;
    end if;
    if not exists (select 1 from private.phase3_store_cart_items existing where existing.customer_id = customer
      and existing.variant_id = item.variant)
      and (select count(*) from private.phase3_store_cart_items existing where existing.customer_id = customer) >= 24 then
      issues := issues || jsonb_build_array(jsonb_build_object('variantId', item.variant, 'reason', 'cart_limit'));
      continue;
    end if;
    -- Keep the larger quantity for a matching SKU, so repeating a merge cannot inflate the cart.
    insert into private.phase3_store_cart_items as current_item(customer_id, variant_id, quantity)
      values(customer, item.variant, item.quantity)
      on conflict on constraint phase3_store_cart_items_pkey
      do update set quantity = greatest(current_item.quantity, excluded.quantity);
  end loop;

  update private.phase3_store_cart_merges m set merge_issues = issues
    where m.idempotency_key = phase3_store_cart_merge.idempotency_key;
  return private.phase3_store_cart_merge_data(customer, issues);
end;
$$;

create function private.phase3_store_wishlist_data(customer uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(r.product || jsonb_build_object('available', r.sellable_units > 0)
    order by w.created_at desc, w.variant_id), '[]'::jsonb)
  from private.phase3_store_wishlist_items w
  join private.phase3_store_catalogue_rows r on r.variant_id = w.variant_id
  where w.customer_id = customer;
$$;

create function private.phase3_store_wishlist()
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.phase3_store_wishlist_data(private.phase3_store_customer());
$$;

create function private.phase3_store_wishlist_set(variant_id uuid, saved boolean)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare customer uuid := private.phase3_store_customer();
begin
  if variant_id is null or saved is null then raise exception 'Invalid wishlist item' using errcode = '22023'; end if;
  perform 1 from private.phase3_store_customers c where c.id = customer for update;
  if saved then
    if not exists (select 1 from private.phase3_store_catalogue_rows r where r.variant_id = phase3_store_wishlist_set.variant_id) then
      raise exception 'Product is unavailable' using errcode = '23514';
    end if;
    if not exists (select 1 from private.phase3_store_wishlist_items existing where existing.customer_id = customer
      and existing.variant_id = phase3_store_wishlist_set.variant_id)
      and (select count(*) from private.phase3_store_wishlist_items existing where existing.customer_id = customer) >= 100 then
      raise exception 'The wishlist has reached its item limit' using errcode = '23514';
    end if;
    insert into private.phase3_store_wishlist_items(customer_id, variant_id) values(customer, variant_id)
      on conflict on constraint phase3_store_wishlist_items_pkey do nothing;
  else
    delete from private.phase3_store_wishlist_items item
    where item.customer_id = customer and item.variant_id = phase3_store_wishlist_set.variant_id;
  end if;
  return private.phase3_store_wishlist_data(customer);
end;
$$;

create function private.phase3_store_address_data(a private.phase3_store_addresses)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', (a).id, 'recipientName', (a).recipient_name, 'phone', (a).phone, 'line1', (a).line1,
    'line2', (a).line2, 'locality', (a).locality, 'city', (a).city, 'state', (a).state,
    'postalCode', (a).postal_code, 'country', (a).country, 'instructions', (a).instructions, 'isDefault', (a).is_default
  ));
$$;

create function private.phase3_store_addresses_data(customer uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(private.phase3_store_address_data(a) order by a.is_default desc, a.created_at, a.id), '[]'::jsonb)
  from private.phase3_store_addresses a where a.customer_id = customer;
$$;

create function private.phase3_store_addresses()
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.phase3_store_addresses_data(private.phase3_store_customer());
$$;

create function private.phase3_store_address_save(address_id uuid, details jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  customer uuid := private.phase3_store_customer();
  make_default boolean;
  address private.phase3_store_addresses%rowtype;
begin
  if jsonb_typeof(details) is distinct from 'object' or octet_length(details::text) > 6000 then
    raise exception 'Invalid delivery address' using errcode = '22023';
  end if;
  if exists (select 1 from jsonb_each(details) e
    where (e.key = 'isDefault' and jsonb_typeof(e.value) <> 'boolean')
      or (e.key <> 'isDefault' and (e.key not in ('recipientName','phone','line1','line2','locality','city','state','postalCode','country','instructions')
        or jsonb_typeof(e.value) not in ('string','null'))))
  then raise exception 'Invalid delivery address field' using errcode = '22023'; end if;

  perform 1 from private.phase3_store_customers c where c.id = customer for update;
  if address_id is not null then
    select a.* into address from private.phase3_store_addresses a where a.id = address_id and a.customer_id = customer;
    if not found then raise exception 'Address is unavailable' using errcode = '42501'; end if;
  elsif (select count(*) from private.phase3_store_addresses a where a.customer_id = customer) >= 20 then
    raise exception 'The address list has reached its limit' using errcode = '23514';
  end if;

  make_default := (details->'isDefault') = 'true'::jsonb
    or not exists (select 1 from private.phase3_store_addresses a where a.customer_id = customer and a.id is distinct from address_id);

  if make_default then
    update private.phase3_store_addresses a set is_default = false where a.customer_id = customer and a.is_default;
  end if;

  insert into private.phase3_store_addresses(id, customer_id, recipient_name, phone, line1, line2,
    locality, city, state, postal_code, country, instructions, is_default)
  values(coalesce(address_id, gen_random_uuid()), customer, btrim(details->>'recipientName'), btrim(details->>'phone'),
    btrim(details->>'line1'), nullif(btrim(details->>'line2'),''), nullif(btrim(details->>'locality'),''),
    btrim(details->>'city'), btrim(details->>'state'), upper(btrim(details->>'postalCode')),
    upper(btrim(details->>'country')), nullif(btrim(details->>'instructions'),''), coalesce(make_default, false))
  on conflict on constraint phase3_store_addresses_pkey do update
  set recipient_name = excluded.recipient_name, phone = excluded.phone, line1 = excluded.line1, line2 = excluded.line2,
    locality = excluded.locality, city = excluded.city, state = excluded.state, postal_code = excluded.postal_code,
    country = excluded.country, instructions = excluded.instructions, is_default = excluded.is_default;

  if not exists (select 1 from private.phase3_store_addresses a where a.customer_id = customer and a.is_default) then
    update private.phase3_store_addresses a set is_default = true where a.id = (
      select d.id from private.phase3_store_addresses d where d.customer_id = customer order by d.created_at, d.id limit 1
    );
  end if;
  return private.phase3_store_addresses_data(customer);
end;
$$;

create function private.phase3_store_address_remove(address_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  customer uuid := private.phase3_store_customer();
  was_default boolean;
begin
  perform 1 from private.phase3_store_customers c where c.id = customer for update;
  delete from private.phase3_store_addresses a where a.id = address_id and a.customer_id = customer
  returning a.is_default into was_default;
  if not found then raise exception 'Address is unavailable' using errcode = '42501'; end if;
  if was_default then
    update private.phase3_store_addresses a set is_default = true where a.id = (
      select d.id from private.phase3_store_addresses d where d.customer_id = customer order by d.created_at, d.id limit 1
    );
  end if;
  return private.phase3_store_addresses_data(customer);
end;
$$;

create function private.phase3_store_order_data(o private.phase3_store_orders)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'id', (o).id, 'reference', (o).reference, 'status', (o).status,
    'createdAt', (o).created_at, 'expiresAt', (o).expires_at,
    'subtotalMinor', (o).subtotal_minor, 'deliveryMinor', (o).delivery_minor, 'totalMinor', (o).total_minor,
    'currency', (o).currency, 'address', (o).address_snapshot,
    'items', coalesce((select jsonb_agg(jsonb_build_object('id', i.id, 'variantId', i.variant_id,
      'name', i.product_name, 'packSize', i.pack_size, 'priceMinor', i.price_minor, 'quantity', i.quantity)
      order by i.id) from private.phase3_store_order_items i where i.order_id = (o).id), '[]'::jsonb)
  );
$$;

create function private.phase3_store_orders(order_id uuid default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare customer uuid := private.phase3_store_customer();
begin
  return coalesce((
    select jsonb_agg(private.phase3_store_order_data(item.order_row) order by item.created_at desc, item.id)
    from (select o as order_row, o.created_at, o.id from private.phase3_store_orders o
      where o.customer_id = customer and (order_id is null or o.id = order_id)
      order by o.created_at desc, o.id limit 40) item
  ), '[]'::jsonb);
end;
$$;

create function private.phase3_store_quote_data(customer uuid, address_id uuid)
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  address private.phase3_store_addresses%rowtype;
  setup private.phase3_store_checkout_config%rowtype;
  delivery bigint;
  subtotal bigint;
  lines jsonb;
  body jsonb;
  orderable boolean;
begin
  select c.* into setup from private.phase3_store_checkout_config c where c.singleton;
  if not found or not setup.enabled or not setup.prices_include_tax then
    return jsonb_build_object('available', false, 'reason', 'Checkout is unavailable until delivery and payment are configured.');
  end if;

  select a.* into address from private.phase3_store_addresses a where a.id = address_id and a.customer_id = customer;
  if not found then return jsonb_build_object('available', false, 'reason', 'Choose a saved delivery address.'); end if;
  select rule.delivery_minor into delivery from private.phase3_store_delivery_rules rule
  where rule.country = address.country and rule.postal_code = address.postal_code and rule.active;
  if not found then return jsonb_build_object('available', false, 'reason', 'Delivery is unavailable for this address.'); end if;

  select
    sum(item.quantity::bigint * (r.product->>'priceMinor')::bigint),
    coalesce(bool_and(r.variant_id is not null and r.purchase_eligibility = 'general_sale'
      and item.quantity <= r.max_order_quantity and item.quantity <= r.sellable_units), false),
    jsonb_agg(jsonb_build_object(
      'variantId', item.variant_id, 'quantity', item.quantity, 'name', r.name,
      'packSize', r.product->>'packSize', 'priceMinor', (r.product->>'priceMinor')::bigint
    ) order by item.variant_id)
  into subtotal, orderable, lines
  from private.phase3_store_cart_items item
  left join private.phase3_store_catalogue_rows r on r.variant_id = item.variant_id
  where item.customer_id = customer;

  if lines is null then return jsonb_build_object('available', false, 'reason', 'Your cart is empty.'); end if;
  if not orderable then return jsonb_build_object('available', false, 'reason', 'Update unavailable items in your cart.'); end if;

  body := jsonb_build_object('available', true, 'currency', 'INR', 'subtotalMinor', subtotal,
    'deliveryMinor', delivery, 'totalMinor', subtotal + delivery, 'lines', lines,
    'address', private.phase3_store_address_data(address), 'holdMinutes', setup.hold_minutes);
  return body || jsonb_build_object('quoteToken', md5(body::text));
end;
$$;

create function private.phase3_store_quote(address_id uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
  select private.phase3_store_quote_data(private.phase3_store_customer(), address_id) - array['lines','address','holdMinutes'];
$$;

create function private.phase3_store_release_order(target uuid, next_status text, actor uuid)
returns void language plpgsql security invoker set search_path = '' as $$
declare allocation record;
begin
  update private.phase3_store_orders o set status = next_status where o.id = target and o.status = 'pending_payment';
  if not found then return; end if;

  for allocation in
    select a.batch_id, sum(a.quantity)::integer as quantity from private.phase3_store_allocations a
      join private.phase3_store_order_items i on i.id = a.order_item_id
    where i.order_id = target and a.status = 'held' group by a.batch_id order by a.batch_id
  loop
    update private.phase3_store_batches b set reserved = b.reserved - allocation.quantity
      where b.id = allocation.batch_id and b.reserved >= allocation.quantity;
    if not found then raise exception 'Reservation accounting is inconsistent' using errcode = '23514'; end if;
    insert into private.phase3_store_batch_movements(batch_id, order_id, actor_id, reserved_delta, reason)
    values(allocation.batch_id, target, actor, -allocation.quantity, next_status);
  end loop;
  update private.phase3_store_allocations a set status = 'released'
  where a.status = 'held' and exists (select 1 from private.phase3_store_order_items i where i.id = a.order_item_id and i.order_id = target);
  insert into private.phase3_store_order_history(order_id, status, actor_id) values(target, next_status, actor);
end;
$$;

create function private.phase3_store_expire_pending()
returns integer language plpgsql security invoker set search_path = '' as $$
declare
  order_record record;
  count_expired integer := 0;
begin
  -- A single lock order coordinates reservations, expiry and admin adjustments. No lock survives the transaction.
  perform pg_advisory_xact_lock(403235, 1);
  for order_record in select o.id from private.phase3_store_orders o
    where o.status = 'pending_payment' and o.expires_at <= clock_timestamp()
    order by o.expires_at, o.id limit 100 for update
  loop
    perform private.phase3_store_release_order(order_record.id, 'expired', null);
    count_expired := count_expired + 1;
  end loop;
  return count_expired;
end;
$$;

create function public.phase3_store_expire_pending()
returns integer language sql volatile security definer set search_path = '' as $$
  select private.phase3_store_expire_pending();
$$;

create function private.phase3_store_reserve(address_id uuid, idempotency_key uuid, quote_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  customer uuid := private.phase3_store_customer();
  actor uuid := private.phase3_store_identity();
  quote jsonb;
  order_record private.phase3_store_orders%rowtype;
  item_id uuid;
  item record;
  batch record;
  remaining integer;
  allocated integer;
  resale_day date := (clock_timestamp() at time zone 'Asia/Kolkata')::date;
begin
  if address_id is null or idempotency_key is null or quote_token is null or quote_token !~ '^[0-9a-f]{32}$' then
    raise exception 'A current checkout quote is required' using errcode = '22023';
  end if;
  perform 1 from private.phase3_store_customers c where c.id = customer for update;
  perform private.phase3_store_expire_pending();

  select o.* into order_record from private.phase3_store_orders o
    where o.customer_id = customer and o.checkout_key = idempotency_key;
  if found then
    if order_record.address_id is distinct from address_id or order_record.quote_token is distinct from quote_token then
      raise exception 'Checkout operation was already used with a different order' using errcode = '23514';
    end if;
    return private.phase3_store_order_data(order_record);
  end if;
  if exists (select 1 from private.phase3_store_orders o where o.customer_id = customer and o.status = 'pending_payment') then
    raise exception 'An existing checkout still holds your stock' using errcode = '23514';
  end if;

  -- Freeze the reviewed catalogue values and delivery policy for the short allocation transaction.
  perform 1 from private.phase3_store_cart_items i
    join private.phase3_store_variants v on v.id = i.variant_id
    join private.phase3_store_products p on p.id = v.product_id
    where i.customer_id = customer order by v.id for share of v, p;
  perform 1 from private.phase3_store_checkout_config s where s.singleton for share;
  perform 1 from private.phase3_store_delivery_rules r join private.phase3_store_addresses a
    on a.country = r.country and a.postal_code = r.postal_code
    where a.id = address_id and a.customer_id = customer for share of r;

  quote := private.phase3_store_quote_data(customer, address_id);
  if quote->>'available' is distinct from 'true' or quote->>'quoteToken' is distinct from quote_token then
    raise exception 'Checkout details changed. Review your current quote.' using errcode = '23514';
  end if;

  insert into private.phase3_store_orders(customer_id, checkout_key, address_id, quote_token,
    address_snapshot, subtotal_minor, delivery_minor, currency, expires_at)
  values(customer, idempotency_key, address_id, quote_token, quote->'address',
    (quote->>'subtotalMinor')::bigint, (quote->>'deliveryMinor')::bigint, quote->>'currency',
    clock_timestamp() + make_interval(mins => (quote->>'holdMinutes')::integer))
  returning * into order_record;

  for item in select (e->>'variantId')::uuid as variant, e->>'name' as name,
    e->>'packSize' as pack_size, (e->>'priceMinor')::bigint as price_minor, (e->>'quantity')::integer as quantity
    from jsonb_array_elements(quote->'lines') e order by 1
  loop
    insert into private.phase3_store_order_items(order_id, variant_id, product_name, pack_size, price_minor, quantity)
    values(order_record.id, item.variant, item.name, item.pack_size, item.price_minor, item.quantity)
    returning id into item_id;
    remaining := item.quantity;

    for batch in select b.id, b.on_hand - b.reserved - b.committed as available_quantity
      from private.phase3_store_batches b
      join private.phase3_store_warehouses w on w.id = b.warehouse_id
      join private.phase3_store_variants v on v.id = b.variant_id
      where b.variant_id = item.variant and w.active and b.status = 'sellable'
        and b.expires_on - resale_day > 0 and b.expires_on - resale_day >= v.min_shelf_life_days
        and b.on_hand::bigint > b.reserved::bigint + b.committed
      order by b.expires_on, b.id for update of b for share of w
    loop
      allocated := least(batch.available_quantity, remaining);
      update private.phase3_store_batches b set reserved = b.reserved + allocated
        where b.id = batch.id and b.on_hand::bigint - b.reserved - b.committed >= allocated;
      if not found then raise exception 'Stock changed. Review your cart.' using errcode = '23514'; end if;
      insert into private.phase3_store_allocations(order_item_id, variant_id, batch_id, quantity)
        values(item_id, item.variant, batch.id, allocated);
      insert into private.phase3_store_batch_movements(batch_id, order_id, actor_id, reserved_delta, reason)
        values(batch.id, order_record.id, actor, allocated, 'checkout_hold');
      remaining := remaining - allocated;
      exit when remaining = 0;
    end loop;

    if remaining > 0 then raise exception 'Stock changed. Review your cart.' using errcode = '23514'; end if;
  end loop;

  insert into private.phase3_store_order_history(order_id, status, actor_id)
    values(order_record.id, 'pending_payment', actor);
  return private.phase3_store_order_data(order_record);
end;
$$;

create function private.phase3_store_order_cancel(order_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  customer uuid := private.phase3_store_customer();
  order_record private.phase3_store_orders%rowtype;
begin
  perform pg_advisory_xact_lock(403235, 1);
  select o.* into order_record from private.phase3_store_orders o where o.id = order_id and o.customer_id = customer for update;
  if not found then raise exception 'Order is unavailable' using errcode = '42501'; end if;
  if order_record.status = 'pending_payment' then
    perform private.phase3_store_release_order(order_record.id,
      case when order_record.expires_at <= clock_timestamp() then 'expired' else 'cancelled' end,
      private.phase3_store_identity());
    select o.* into order_record from private.phase3_store_orders o where o.id = order_id;
  end if;
  return private.phase3_store_order_data(order_record);
end;
$$;

create function private.phase3_store_admin_scope(scope text)
returns boolean language sql stable security definer set search_path = '' as $$
  select private.live_account_id() is not null and (auth.jwt() ->> 'aal') is not distinct from 'aal2'
    and exists (
      select 1 from auth.mfa_factors f
      where f.user_id = (select private.live_account_id()) and f.factor_type = 'totp' and f.status = 'verified'
    )
    and exists (
      select 1 from jsonb_array_elements(case when jsonb_typeof(auth.jwt()->'amr') = 'array'
        then auth.jwt()->'amr' else '[]'::jsonb end) method
      where method->>'method' = 'totp' or method = '"totp"'::jsonb
    )
    and case scope
      when 'catalogue' then private.has_role('product_admin') or private.has_role('admin') or private.has_role('super_admin')
      when 'orders' then private.has_role('orders_admin') or private.has_role('admin') or private.has_role('super_admin')
      else false end;
$$;

create function private.phase3_store_require_catalogue_admin()
returns uuid language plpgsql stable security invoker set search_path = '' as $$
begin
  if not private.phase3_store_admin_scope('catalogue') then
    raise exception 'Store administration is unavailable' using errcode = '42501';
  end if;
  return private.live_account_id();
end;
$$;

create function private.phase3_store_admin_overview()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  catalogue boolean := private.phase3_store_admin_scope('catalogue');
  can_orders boolean := private.phase3_store_admin_scope('orders');
  products jsonb := '[]'::jsonb;
  variants jsonb := '[]'::jsonb;
  warehouses jsonb := '[]'::jsonb;
  batches jsonb := '[]'::jsonb;
  orders jsonb := '[]'::jsonb;
begin
  if not catalogue and not can_orders then raise exception 'Store administration is unavailable' using errcode = '42501'; end if;

  if catalogue then
    select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'slug', p.slug, 'name', p.name,
      'publicationStatus', p.publication_status, 'reviewStatus', p.review_status)
      order by p.name, p.id), '[]'::jsonb) into products
    from (select product.* from private.phase3_store_products product order by product.name, product.id limit 100) p;

    select coalesce(jsonb_agg(jsonb_build_object('id', item.id, 'productId', item.product_id,
      'sku', item.sku, 'packSize', item.pack_size, 'priceMinor', item.price_minor, 'active', item.active)
      order by item.sku, item.id), '[]'::jsonb) into variants
    from (select v.* from private.phase3_store_variants v order by v.sku, v.id limit 100) item;

    select coalesce(jsonb_agg(jsonb_build_object('id', w.id, 'name', w.name)
      order by w.name, w.id), '[]'::jsonb) into warehouses
    from (select wh.* from private.phase3_store_warehouses wh where wh.active order by wh.name, wh.id limit 40) w;

    select coalesce(jsonb_agg(jsonb_build_object('id', item.id, 'variantId', item.variant_id,
      'warehouseId', item.warehouse_id, 'batchNumber', item.batch_number, 'expiresOn', item.expires_on,
      'status', item.status, 'onHand', item.on_hand, 'reserved', item.reserved, 'committed', item.committed)
      order by item.expires_on, item.id), '[]'::jsonb) into batches
    from (select b.* from private.phase3_store_batches b order by b.expires_on, b.id limit 100) item;
  end if;

  if can_orders then
    select coalesce(jsonb_agg(private.phase3_store_order_data(item.order_row)
      order by item.created_at desc, item.id), '[]'::jsonb) into orders
    from (select o as order_row, o.created_at, o.id from private.phase3_store_orders o
      order by o.created_at desc, o.id limit 40) item;
  end if;

  return jsonb_build_object('capabilities', jsonb_build_object('catalogue', catalogue, 'orders', can_orders),
    'products', products, 'variants', variants, 'warehouses', warehouses, 'batches', batches, 'orders', orders);
end;
$$;

create function private.phase3_store_admin_product_save(product_id uuid, details jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.phase3_store_require_catalogue_admin();
  saved uuid;
begin
  if jsonb_typeof(details) is distinct from 'object' or octet_length(details::text) > 40000 then
    raise exception 'Invalid catalogue details' using errcode = '22023';
  end if;
  if product_id is not null then
    perform 1 from private.phase3_store_products p where p.id = product_id and p.publication_status = 'draft' for update;
    if not found then raise exception 'Unpublish the product before editing catalogue details' using errcode = '23514'; end if;
  end if;

  insert into private.phase3_store_products(id, slug, name, description, brand, manufacturer, category,
    formulation, ingredients, precautions, image, purchase_eligibility, featured)
  values(coalesce(product_id, gen_random_uuid()), lower(btrim(details->>'slug')), btrim(details->>'name'),
    btrim(details->>'description'), btrim(details->>'brand'), btrim(details->>'manufacturer'),
    btrim(details->>'category'), btrim(details->>'formulation'), nullif(btrim(details->>'ingredients'),''),
    nullif(btrim(details->>'precautions'),''), nullif(btrim(details->>'image'),''),
    coalesce(details->>'purchaseEligibility', 'pending'), (details->'featured' = 'true'::jsonb) is true)
  on conflict on constraint phase3_store_products_pkey do update set
    slug = excluded.slug, name = excluded.name, description = excluded.description, brand = excluded.brand,
    manufacturer = excluded.manufacturer, category = excluded.category, formulation = excluded.formulation,
    ingredients = excluded.ingredients, precautions = excluded.precautions, image = excluded.image,
    purchase_eligibility = excluded.purchase_eligibility, featured = excluded.featured,
    review_status = 'pending', reviewed_at = null, reviewed_by = null
  returning id into saved;

  insert into private.audit_log(actor_user_id, action, entity_type, entity_id)
    values(actor, 'store_product_saved', 'store_product', saved);
  return saved;
end;
$$;

create function private.phase3_store_admin_variant_save(product_id uuid, variant_id uuid, details jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.phase3_store_require_catalogue_admin();
  saved uuid;
begin
  if jsonb_typeof(details) is distinct from 'object' or not coalesce(pg_input_is_valid(details->>'priceMinor','bigint'), false)
    or (details->>'minShelfLifeDays' is not null and not pg_input_is_valid(details->>'minShelfLifeDays','integer'))
    or (details->>'maxOrderQuantity' is not null and not pg_input_is_valid(details->>'maxOrderQuantity','integer')) then
    raise exception 'Invalid catalogue variant' using errcode = '22023';
  end if;
  perform 1 from private.phase3_store_products p where p.id = product_id and p.publication_status = 'draft' for update;
  if not found then raise exception 'Unpublish the product before editing variants' using errcode = '23514'; end if;
  if variant_id is not null and not exists (
    select 1 from private.phase3_store_variants v where v.id = variant_id and v.product_id = phase3_store_admin_variant_save.product_id
  ) then raise exception 'Variant is unavailable' using errcode = '42501'; end if;

  insert into private.phase3_store_variants(id, product_id, sku, pack_size, price_minor, active, max_order_quantity, min_shelf_life_days)
  values(coalesce(variant_id, gen_random_uuid()), product_id, btrim(details->>'sku'), btrim(details->>'packSize'),
    (details->>'priceMinor')::bigint, (details->'active' = 'true'::jsonb) is true,
    coalesce((details->>'maxOrderQuantity')::integer, 20), (details->>'minShelfLifeDays')::integer)
  on conflict on constraint phase3_store_variants_pkey do update set
    sku = excluded.sku, pack_size = excluded.pack_size, price_minor = excluded.price_minor, active = excluded.active,
    max_order_quantity = excluded.max_order_quantity, min_shelf_life_days = excluded.min_shelf_life_days
  returning id into saved;
  update private.phase3_store_products p set review_status = 'pending', reviewed_at = null, reviewed_by = null
    where p.id = product_id;
  insert into private.audit_log(actor_user_id, action, entity_type, entity_id)
    values(actor, 'store_variant_saved', 'store_variant', saved);
  return saved;
end;
$$;

create function private.phase3_store_admin_publish(product_id uuid, published boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := private.phase3_store_require_catalogue_admin();
begin
  if published is null or product_id is null then raise exception 'Invalid publication change' using errcode = '22023'; end if;
  update private.phase3_store_products p set publication_status = case when published then 'published' else 'draft' end
    where p.id = product_id and (not published or (
      p.review_status = 'approved' and p.reviewed_at <= now() and p.purchase_eligibility <> 'pending'
      and exists (select 1 from private.phase3_store_variants v where v.product_id = p.id and v.active)
    ));
  if not found then raise exception 'Approved product and active variant required' using errcode = '23514'; end if;
  insert into private.audit_log(actor_user_id, action, entity_type, entity_id)
    values(actor, case when published then 'store_product_published' else 'store_product_unpublished' end, 'store_product', product_id);
end;
$$;

create function private.phase3_store_admin_batch_receive(variant_id uuid, warehouse_id uuid, details jsonb)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.phase3_store_require_catalogue_admin();
  batch uuid;
  quantity integer;
  reason text := nullif(btrim(details->>'reason'), '');
begin
  if jsonb_typeof(details) is distinct from 'object' or reason is null
    or not coalesce(pg_input_is_valid(details->>'quantity','integer'), false)
    or not coalesce(pg_input_is_valid(details->>'expiresOn','date'), false)
    or (details->>'manufacturedOn' is not null and not pg_input_is_valid(details->>'manufacturedOn','date'))
  then raise exception 'Batch receipt requires valid details and an acquisition reference' using errcode = '22023'; end if;
  quantity := (details->>'quantity')::integer;
  if quantity <= 0 then raise exception 'Batch receipt requires a positive quantity' using errcode = '22023'; end if;

  perform pg_advisory_xact_lock(403235, 1);
  if not exists (select 1 from private.phase3_store_warehouses w where w.id = warehouse_id and w.active)
    or not exists (select 1 from private.phase3_store_variants v where v.id = variant_id)
  then raise exception 'Warehouse or variant unavailable' using errcode = '23514'; end if;
  insert into private.phase3_store_batches(variant_id, warehouse_id, batch_number, manufactured_on, expires_on, on_hand)
  values(variant_id, warehouse_id, btrim(details->>'batchNumber'), (details->>'manufacturedOn')::date,
    (details->>'expiresOn')::date, quantity) returning id into batch;
  insert into private.phase3_store_batch_movements(batch_id, actor_id, on_hand_delta, reason)
    values(batch, actor, quantity, reason);
  return batch;
end;
$$;

create function private.phase3_store_admin_batch_adjust(batch_id uuid, delta integer, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare actor uuid := private.phase3_store_require_catalogue_admin();
begin
  if delta is null or delta = 0 or length(btrim(coalesce(reason, ''))) not between 1 and 500 then
    raise exception 'Inventory adjustment requires a quantity and a reason' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(403235, 1);

  update private.phase3_store_batches b set on_hand = (b.on_hand::bigint + delta)::integer
  where b.id = batch_id and b.on_hand::bigint + delta between (b.reserved::bigint + b.committed) and 2147483647;
  if not found then raise exception 'Adjustment would conflict with existing stock or allocations' using errcode = '23514'; end if;
  insert into private.phase3_store_batch_movements(batch_id, actor_id, on_hand_delta, reason)
    values(batch_id, actor, delta, btrim(reason));
end;
$$;

create function private.phase3_store_admin_batch_status(batch_id uuid, status_name text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.phase3_store_require_catalogue_admin();
  affected record;
begin
  if status_name is null or status_name not in ('sellable','quarantined','damaged','recalled') then
    raise exception 'Invalid inventory status' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(403235, 1);

  update private.phase3_store_batches b set status = status_name where b.id = batch_id and (
    status_name <> 'sellable' or (b.status = 'quarantined' and b.expires_on > (now() at time zone 'Asia/Kolkata')::date)
  );
  if not found then raise exception 'Batch cannot be moved to this status' using errcode = '23514'; end if;

  if status_name <> 'sellable' then
    for affected in
      select distinct item.order_id from private.phase3_store_allocations a
      join private.phase3_store_order_items item on item.id = a.order_item_id
      where a.batch_id = phase3_store_admin_batch_status.batch_id and a.status = 'held'
      order by item.order_id
    loop
      perform private.phase3_store_release_order(affected.order_id, 'cancelled', actor);
    end loop;
  end if;
  insert into private.audit_log(actor_user_id, action, entity_type, entity_id)
    values(actor, 'store_batch_' || status_name, 'store_batch', batch_id);
end;
$$;

create function public.phase3_store_account()
returns jsonb language sql stable security invoker set search_path = '' as $$ select private.phase3_store_account(); $$;
create function public.phase3_store_enable(name text)
returns jsonb language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_enable(name); $$;
create function public.phase3_store_cart()
returns jsonb language sql stable security invoker set search_path = '' as $$ select private.phase3_store_cart(); $$;
create function public.phase3_store_cart_set(variant_id uuid, quantity integer)
returns jsonb language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_cart_set(variant_id, quantity); $$;
create function public.phase3_store_cart_merge(items jsonb, idempotency_key uuid)
returns jsonb language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_cart_merge(items, idempotency_key); $$;
create function public.phase3_store_wishlist()
returns jsonb language sql stable security invoker set search_path = '' as $$ select private.phase3_store_wishlist(); $$;
create function public.phase3_store_wishlist_set(variant_id uuid, saved boolean)
returns jsonb language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_wishlist_set(variant_id, saved); $$;
create function public.phase3_store_addresses()
returns jsonb language sql stable security invoker set search_path = '' as $$ select private.phase3_store_addresses(); $$;
create function public.phase3_store_address_save(address_id uuid, details jsonb)
returns jsonb language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_address_save(address_id, details); $$;
create function public.phase3_store_address_remove(address_id uuid)
returns jsonb language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_address_remove(address_id); $$;
create function public.phase3_store_orders(order_id uuid default null)
returns jsonb language sql stable security invoker set search_path = '' as $$ select private.phase3_store_orders(order_id); $$;
create function public.phase3_store_quote(address_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$ select private.phase3_store_quote(address_id); $$;
create function public.phase3_store_reserve(address_id uuid, idempotency_key uuid, quote_token text)
returns jsonb language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_reserve(address_id, idempotency_key, quote_token); $$;
create function public.phase3_store_order_cancel(order_id uuid)
returns jsonb language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_order_cancel(order_id); $$;
create function public.phase3_store_admin_overview()
returns jsonb language sql stable security invoker set search_path = '' as $$ select private.phase3_store_admin_overview(); $$;
create function public.phase3_store_admin_product_save(product_id uuid, details jsonb)
returns uuid language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_admin_product_save(product_id, details); $$;
create function public.phase3_store_admin_variant_save(product_id uuid, variant_id uuid, details jsonb)
returns uuid language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_admin_variant_save(product_id, variant_id, details); $$;
create function public.phase3_store_admin_publish(product_id uuid, published boolean)
returns void language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_admin_publish(product_id, published); $$;
create function public.phase3_store_admin_batch_receive(variant_id uuid, warehouse_id uuid, details jsonb)
returns uuid language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_admin_batch_receive(variant_id, warehouse_id, details); $$;
create function public.phase3_store_admin_batch_adjust(batch_id uuid, delta integer, reason text)
returns void language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_admin_batch_adjust(batch_id, delta, reason); $$;
create function public.phase3_store_admin_batch_status(batch_id uuid, status_name text)
returns void language sql volatile security invoker set search_path = '' as $$ select private.phase3_store_admin_batch_status(batch_id, status_name); $$;

do $$
declare fn record;
begin
  for fn in select p.oid::regprocedure as signature, p.proname, n.nspname
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public','private') and left(p.proname, 13) = 'phase3_store_'
  loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', fn.signature);
    if fn.proname = 'phase3_store_catalogue' then
      execute format('grant execute on function %s to anon, authenticated', fn.signature);
    elsif fn.proname = 'phase3_store_expire_pending' then
      if fn.nspname = 'public' then execute format('grant execute on function %s to service_role', fn.signature); end if;
    elsif fn.nspname = 'public' or fn.proname in (
      'phase3_store_account','phase3_store_enable','phase3_store_cart','phase3_store_cart_set','phase3_store_cart_merge',
      'phase3_store_wishlist','phase3_store_wishlist_set','phase3_store_addresses','phase3_store_address_save',
      'phase3_store_address_remove','phase3_store_orders','phase3_store_quote','phase3_store_reserve','phase3_store_order_cancel',
      'phase3_store_admin_overview','phase3_store_admin_product_save','phase3_store_admin_variant_save','phase3_store_admin_publish',
      'phase3_store_admin_batch_receive','phase3_store_admin_batch_adjust','phase3_store_admin_batch_status'
    ) then execute format('grant execute on function %s to authenticated', fn.signature);
    end if;
  end loop;
end;
$$;
