-- Synthetic store QA. The migration never publishes these products or enables checkout.
begin;

insert into auth.users(id,email,email_confirmed_at,raw_user_meta_data)
select ('30000000-0000-4000-8000-' || lpad(actor::text,12,'0'))::uuid,
  'v2-store-fixture-' || actor || '@example.invalid', now(), '{"role":"admin"}'::jsonb
from generate_series(1,5) actor;
insert into auth.sessions(id,user_id)
select id,id from auth.users where email like 'v2-store-fixture-%@example.invalid';
insert into public.profiles(id,display_name) values
('30000000-0000-4000-8000-000000000003','Synthetic doctor'),
('30000000-0000-4000-8000-000000000004','Synthetic catalogue operator'),
('30000000-0000-4000-8000-000000000005','Synthetic orders operator');
insert into private.account_roles(user_id,role) values
('30000000-0000-4000-8000-000000000003','doctor'),
('30000000-0000-4000-8000-000000000004','product_admin'),
('30000000-0000-4000-8000-000000000005','orders_admin');
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at)
select id,id,'totp','verified',now(),now() from public.profiles
where id in ('30000000-0000-4000-8000-000000000004','30000000-0000-4000-8000-000000000005');

insert into private.phase3_store_products
(id,slug,name,description,brand,manufacturer,category,formulation,purchase_eligibility,review_status,reviewed_at,reviewed_by,publication_status)
values
('30000000-0000-4000-8000-000000000011','synthetic-limited','Synthetic limited item','Fixture only',
  'Synthetic','Synthetic','Test','Test','general_sale','approved',now(),'30000000-0000-4000-8000-000000000004','published'),
('30000000-0000-4000-8000-000000000012','synthetic-rx','Synthetic restricted item','Fixture only',
  'Synthetic','Synthetic','Test','Test','prescription_required','approved',now(),'30000000-0000-4000-8000-000000000004','published'),
('30000000-0000-4000-8000-000000000013','synthetic-private','Synthetic private item','Fixture only',
  'Synthetic','Synthetic','Test','Test','pending','pending',null,null,'draft');

insert into private.phase3_store_variants(id,product_id,sku,pack_size,price_minor,active,min_shelf_life_days)
values
('30000000-0000-4000-8000-000000000021','30000000-0000-4000-8000-000000000011','synthetic-v1','1 packet',5000,true,3),
('30000000-0000-4000-8000-000000000022','30000000-0000-4000-8000-000000000012','synthetic-v2','1 packet',6000,true,3),
('30000000-0000-4000-8000-000000000023','30000000-0000-4000-8000-000000000013','synthetic-v3','1 packet',7000,true,3);
insert into private.phase3_store_warehouses(id,name,active) values
('30000000-0000-4000-8000-000000000031','Synthetic warehouse',true);
insert into private.phase3_store_batches(id,variant_id,warehouse_id,batch_number,expires_on,status,on_hand) values
('30000000-0000-4000-8000-000000000041','30000000-0000-4000-8000-000000000021','30000000-0000-4000-8000-000000000031',
  'synthetic-available',(now() at time zone 'Asia/Kolkata')::date + 30,'sellable',1),
('30000000-0000-4000-8000-000000000042','30000000-0000-4000-8000-000000000021','30000000-0000-4000-8000-000000000031',
  'synthetic-expired',(now() at time zone 'Asia/Kolkata')::date - 1,'sellable',40),
('30000000-0000-4000-8000-000000000043','30000000-0000-4000-8000-000000000021','30000000-0000-4000-8000-000000000031',
  'synthetic-quarantined',(now() at time zone 'Asia/Kolkata')::date + 40,'quarantined',40);
create temporary table store_fixture_checkpoint(actor integer primary key,address_id uuid,quote_token text,order_id uuid);
grant select, insert, update on store_fixture_checkpoint to authenticated;

set local role anon;
do $$
begin
  if jsonb_array_length(public.phase3_store_catalogue()) is distinct from 2
    or public.phase3_store_catalogue(product_slug => 'synthetic-rx')->0->>'restricted' is distinct from 'true'
    or public.phase3_store_catalogue(product_slug => 'synthetic-rx')->0->>'available' is distinct from 'false'
    or jsonb_array_length(public.phase3_store_catalogue(variant_ids => array['30000000-0000-4000-8000-000000000021']::uuid[])) is distinct from 1
    or has_function_privilege(current_user,'public.phase3_store_orders(uuid)','execute')
    or has_function_privilege(current_user,'public.phase3_store_expire_pending()','execute')
    or has_table_privilege(current_user,(
      select c.oid from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'private' and c.relname = 'phase3_store_batches'
    ),'select')
  then raise exception 'Public catalogue or grant boundary failed'; end if;
end;
$$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$
declare
  saved_address uuid;
  cart jsonb;
  guest_items jsonb := '[{"variantId":"30000000-0000-4000-8000-000000000021","quantity":1},{"variantId":"30000000-0000-4000-8000-000000000022","quantity":1}]';
begin
  if public.phase3_store_account() is not null then raise exception 'Store account was created implicitly'; end if;
  perform public.phase3_store_enable('Synthetic customer A');
  if public.account_effective_roles()->'roles' is distinct from '[]'::jsonb or (select count(*) from public.patient_profiles) <> 0 then
    raise exception 'Store onboarding gained clinical authority';
  end if;
  cart := public.phase3_store_cart_merge(guest_items, '30000000-0000-4000-8000-000000000051');
  if jsonb_array_length(cart->'items') is distinct from 1 or jsonb_array_length(cart->'adjustments') is distinct from 1
    or public.phase3_store_cart_merge(guest_items,'30000000-0000-4000-8000-000000000051') is distinct from cart then
    raise exception 'Guest cart replay, restricted rejection or adjustment disclosure failed';
  end if;
  begin
    perform public.phase3_store_cart_set('30000000-0000-4000-8000-000000000022', 1);
    raise exception 'Restricted SKU was purchasable';
  exception when check_violation then null; end;
  if jsonb_array_length(public.phase3_store_wishlist_set('30000000-0000-4000-8000-000000000021', true)) is distinct from 1 then
    raise exception 'Wishlist write failed';
  end if;
  saved_address := (public.phase3_store_address_save(null,
    '{"recipientName":"Synthetic customer A","phone":"+910000000001","line1":"Test A","city":"Test city","state":"Test state","postalCode":"999991","country":"IN","isDefault":true}') -> 0 ->> 'id')::uuid;
  insert into store_fixture_checkpoint(actor,address_id) values(1,saved_address);
  if public.phase3_store_quote(saved_address)->>'available' is distinct from 'false' then
    raise exception 'Checkout became available without approved policy';
  end if;
  begin
    perform public.phase3_store_admin_overview();
    raise exception 'Customer accessed administrative store data';
  exception when insufficient_privilege then null; end;
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000002","session_id":"30000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$
declare saved_address uuid;
begin
  perform public.phase3_store_enable('Synthetic customer B');
  if jsonb_array_length(public.phase3_store_cart()->'items') is distinct from 0
    or jsonb_array_length(public.phase3_store_wishlist()) is distinct from 0
    or jsonb_array_length(public.phase3_store_addresses()) is distinct from 0
  then raise exception 'Another customer could read private resources'; end if;
  perform public.phase3_store_cart_set('30000000-0000-4000-8000-000000000021',1);
  saved_address := (public.phase3_store_address_save(null,
    '{"recipientName":"Synthetic customer B","phone":"+910000000002","line1":"Test B","city":"Test city","state":"Test state","postalCode":"999991","country":"IN"}') -> 0 ->> 'id')::uuid;
  insert into store_fixture_checkpoint(actor,address_id) values(2,saved_address);
end;
$$;
reset role;

do $$
begin
  if exists (select 1 from private.phase3_store_batches where reserved <> 0) then
    raise exception 'Cart writes reserved physical stock';
  end if;
end;
$$;
insert into private.phase3_store_checkout_config(enabled,hold_minutes,prices_include_tax,approval_reference)
values(true,10,true,'Synthetic transaction-only approval');
insert into private.phase3_store_delivery_rules(country,postal_code,delivery_minor,active)
values('IN','999991',700,true);

set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","aal":"aal1"}';
update store_fixture_checkpoint f set quote_token = public.phase3_store_quote(f.address_id)->>'quoteToken' where actor = 1;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000002","session_id":"30000000-0000-4000-8000-000000000002","aal":"aal1"}';
update store_fixture_checkpoint f set quote_token = public.phase3_store_quote(f.address_id)->>'quoteToken' where actor = 2;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$
declare
  fixture store_fixture_checkpoint%rowtype;
  placed jsonb;
begin
  select * into strict fixture from store_fixture_checkpoint f where f.actor = 1;
  if to_regprocedure('public.phase3_store_test_reserve(uuid,uuid,text)') is not null then
    begin
      perform public.phase3_store_test_reserve(fixture.address_id, '30000000-0000-4000-8000-000000000059', fixture.quote_token);
      raise exception 'The short sandbox hold unexpectedly succeeded';
    exception when check_violation then null;
    end;
    if jsonb_array_length(public.phase3_store_orders()) <> 0 then
      raise exception 'A rejected sandbox order left a reservation behind';
    end if;
  end if;
  placed := public.phase3_store_reserve(fixture.address_id, '30000000-0000-4000-8000-000000000053', fixture.quote_token);
  if placed->>'totalMinor' is distinct from '5700' or placed->>'status' is distinct from 'pending_payment'
    or public.phase3_store_reserve(fixture.address_id, '30000000-0000-4000-8000-000000000053', fixture.quote_token) is distinct from placed
    or jsonb_array_length(public.phase3_store_orders()) is distinct from 1
  then raise exception 'Checkout quote, order snapshot, or retry contract failed'; end if;
  update store_fixture_checkpoint f set order_id = (placed->>'id')::uuid where f.actor = 1;
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000002","session_id":"30000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$
declare
  fixture store_fixture_checkpoint%rowtype;
  other_order uuid;
begin
  select * into strict fixture from store_fixture_checkpoint f where f.actor = 2;
  select f.order_id into strict other_order from store_fixture_checkpoint f where f.actor = 1;
  begin
    perform public.phase3_store_reserve(fixture.address_id,'30000000-0000-4000-8000-000000000054',fixture.quote_token);
    raise exception 'Two independent customer quotes allocated the final unit';
  exception when check_violation then null; end;

  if public.phase3_store_orders(other_order) is distinct from '[]'::jsonb then
    raise exception 'Private order leaked to another customer';
  end if;
  begin
    perform public.phase3_store_order_cancel(other_order);
    raise exception 'Customer cancelled another customer order';
  exception when insufficient_privilege then null; end;
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000003","session_id":"30000000-0000-4000-8000-000000000003","aal":"aal1"}';
do $$
begin
  if public.phase3_store_enable('Do not overwrite clinical name')->>'name' is distinct from 'Synthetic doctor'
    or public.account_effective_roles()->'roles' is distinct from '["doctor"]'::jsonb then
    raise exception 'Doctor role or existing account display information changed';
  end if;
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000004","session_id":"30000000-0000-4000-8000-000000000004","aal":"aal1"}';
do $$
begin
  begin
    perform public.phase3_store_admin_overview();
    raise exception 'Catalogue administration allowed without elevated assurance';
  exception when insufficient_privilege then null; end;
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000004","session_id":"30000000-0000-4000-8000-000000000004","aal":"aal2","amr":[{"method":"totp"}]}';
do $$
declare
  overview jsonb := public.phase3_store_admin_overview();
  received uuid;
begin
  if overview->'capabilities'->>'catalogue' is distinct from 'true'
    or overview->'orders' is distinct from '[]'::jsonb
  then raise exception 'Catalogue operator privileges leaked orders'; end if;
  begin
    perform public.phase3_store_admin_batch_adjust('30000000-0000-4000-8000-000000000041', -1, 'Synthetic adjustment');
    raise exception 'Inventory adjustment erased a reserved unit';
  exception when check_violation then null; end;
  received := public.phase3_store_admin_batch_receive(
    '30000000-0000-4000-8000-000000000021','30000000-0000-4000-8000-000000000031',
    jsonb_build_object('batchNumber','synthetic-received','expiresOn',(now() at time zone 'Asia/Kolkata')::date+60,'quantity',2,'reason','Synthetic acquisition')
  );
  perform public.phase3_store_admin_batch_adjust(received, 1, 'Synthetic stock adjustment');
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000005","session_id":"30000000-0000-4000-8000-000000000005","aal":"aal2","amr":["totp"]}';
do $$
declare overview jsonb := public.phase3_store_admin_overview();
begin
  if overview->'capabilities'->>'orders' is distinct from 'true'
    or overview->'products' is distinct from '[]'::jsonb or jsonb_array_length(overview->'orders') is distinct from 1
  then raise exception 'Order operator privileges leaked catalogue administration'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$
declare
  fixture store_fixture_checkpoint%rowtype;
  cancelled jsonb;
begin
  select * into strict fixture from store_fixture_checkpoint f where f.actor = 1;
  perform public.phase3_store_address_remove(fixture.address_id);
  cancelled := public.phase3_store_order_cancel(fixture.order_id);
  if cancelled->>'status' is distinct from 'cancelled' or cancelled->'address'->>'line1' is distinct from 'Test A'
    or public.phase3_store_order_cancel(fixture.order_id) is distinct from cancelled
  then raise exception 'Cancellation replay or immutable address snapshot failed'; end if;
end;
$$;
reset role;

do $$
begin
  if (select reserved from private.phase3_store_batches where id = '30000000-0000-4000-8000-000000000041') <> 0
    or (select sum(reserved_delta) from private.phase3_store_batch_movements where batch_id = '30000000-0000-4000-8000-000000000041') <> 0
    or (select count(*) from private.phase3_store_orders) <> 1
  then raise exception 'Inventory, order or cancellation ledger did not reconcile'; end if;
end;
$$;

-- Capture recording is exercised only through the trusted service RPCs.
update private.phase3_store_checkout_config set hold_minutes = 16 where singleton;
grant select on store_fixture_checkpoint to service_role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000002","session_id":"30000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$
declare
  fixture store_fixture_checkpoint%rowtype;
  placed jsonb;
  current_quote text;
begin
  if has_function_privilege(current_user,'public.phase3_store_register_payment(uuid,text,text,bigint,text)','execute')
    or has_function_privilege(current_user,'public.phase3_store_record_capture(text,text,text,text,bigint,text)','execute')
  then raise exception 'Browser role has payment verification authority'; end if;

  select * into strict fixture from store_fixture_checkpoint f where f.actor = 2;
  current_quote := public.phase3_store_quote(fixture.address_id)->>'quoteToken';
  if to_regprocedure('public.phase3_store_test_reserve(uuid,uuid,text)') is not null then
    placed := public.phase3_store_test_reserve(fixture.address_id,'30000000-0000-4000-8000-000000000055',current_quote);
    if public.phase3_store_test_reserve(fixture.address_id,'30000000-0000-4000-8000-000000000055',current_quote) is distinct from placed
    then raise exception 'Sandbox checkout reservation was not idempotent'; end if;
  else
    placed := public.phase3_store_reserve(fixture.address_id,'30000000-0000-4000-8000-000000000055',current_quote);
  end if;
  update store_fixture_checkpoint f set order_id = (placed->>'id')::uuid where f.actor = 2;
end;
$$;
reset role;

set local role service_role;
do $$
declare
  target_order uuid := (select f.order_id from store_fixture_checkpoint f where f.actor = 2);
  attempt uuid;
  captured jsonb;
begin
  begin
    perform public.phase3_store_register_payment(target_order, 'synthetic', 'bad-attempt', 1, 'INR');
    raise exception 'Payment attempt accepted an amount different from the order';
  exception when check_violation then null; end;
  attempt := public.phase3_store_register_payment(target_order, 'synthetic', 'order-valid', 5700, 'INR');
  if attempt is null or public.phase3_store_register_payment(target_order,'synthetic','order-valid',5700,'INR') is distinct from attempt
  then raise exception 'Payment attempt replay was not idempotent'; end if;

  captured := public.phase3_store_record_capture('synthetic','order-valid','capture-valid','event-valid',5700,'INR');
  if captured->>'status' is distinct from 'applied'
    or public.phase3_store_record_capture('synthetic','order-valid','capture-valid','event-valid',5700,'INR') is distinct from captured
    or public.phase3_store_record_capture('synthetic','order-valid','capture-valid','event-repeat',5700,'INR') is distinct from captured
    or public.phase3_store_record_capture('synthetic','order-valid','capture-extra','event-duplicate-capture',5700,'INR')->>'reason'
      is distinct from 'duplicate_capture'
  then raise exception 'Verified capture, replay, or duplicate reconciliation failed'; end if;

  begin
    perform public.phase3_store_record_capture('synthetic','order-valid','capture-extra','event-valid',5700,'INR');
    raise exception 'An event reference was rebound to a different capture';
  exception when check_violation then null; end;
end;
$$;
reset role;

do $$
begin
  if (select status from private.phase3_store_orders where id = (select order_id from store_fixture_checkpoint where actor = 2)) <> 'confirmed'
    or (select count(*) from private.phase3_store_payment_captures where status = 'applied') <> 1
    or (select reserved from private.phase3_store_batches where id = '30000000-0000-4000-8000-000000000041') <> 0
    or (select committed from private.phase3_store_batches where id = '30000000-0000-4000-8000-000000000041') <> 1
    or (select on_hand from private.phase3_store_batches where id = '30000000-0000-4000-8000-000000000041') <> 1
    or (select count(*) from private.phase3_store_batch_movements where committed_delta = 1) <> 1
  then raise exception 'Capture replay duplicated order confirmation or inventory commitment'; end if;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000004","session_id":"30000000-0000-4000-8000-000000000004","aal":"aal2","amr":[{"method":"totp"}]}';
select public.phase3_store_admin_batch_status((b.value->>'id')::uuid,'sellable')
from jsonb_array_elements(public.phase3_store_admin_overview()->'batches') b
where b.value->>'batchNumber' = 'synthetic-received';
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$
declare
  address_id uuid;
  placed jsonb;
begin
  address_id := (public.phase3_store_address_save(null,
    '{"recipientName":"Synthetic late customer","phone":"+910000000101","line1":"Test late","city":"Test city","state":"Test state","postalCode":"999991","country":"IN"}')
    ->0->>'id')::uuid;
  placed := public.phase3_store_reserve(address_id,'30000000-0000-4000-8000-000000000056',
    public.phase3_store_quote(address_id)->>'quoteToken');
  update store_fixture_checkpoint f set order_id = (placed->>'id')::uuid where f.actor = 1;
end;
$$;
reset role;

set local role service_role;
select public.phase3_store_register_payment((select order_id from store_fixture_checkpoint where actor = 1),
  'synthetic','order-late',5700,'INR');
reset role;

update private.phase3_store_orders o set created_at = clock_timestamp() - interval '2 hours',
  expires_at = clock_timestamp() - interval '1 hour'
where o.id = (select order_id from store_fixture_checkpoint where actor = 1);

set local role service_role;
do $$
begin
  if public.phase3_store_expire_pending() <> 1 then raise exception 'Expired hold was not released'; end if;
  if public.phase3_store_record_capture('synthetic','order-late','capture-late','event-late',5700,'INR')->>'reason'
    is distinct from 'late_capture'
  then raise exception 'Expired capture did not enter reconciliation'; end if;
end;
$$;
reset role;

do $$
begin
  if (select status from private.phase3_store_orders where id = (select order_id from store_fixture_checkpoint where actor = 1)) <> 'review_required'
    or (select count(*) from private.phase3_store_payment_captures where status = 'applied') <> 1
    or (select sum(committed) from private.phase3_store_batches) <> 1
    or (select sum(reserved) from private.phase3_store_batches) <> 0
  then raise exception 'Expired capture committed or retained stock'; end if;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000001","session_id":"30000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$
declare
  address_id uuid := (public.phase3_store_addresses()->0->>'id')::uuid;
  placed jsonb;
begin
  placed := public.phase3_store_reserve(address_id,'30000000-0000-4000-8000-000000000057',
    public.phase3_store_quote(address_id)->>'quoteToken');
  update store_fixture_checkpoint f set order_id = (placed->>'id')::uuid where f.actor = 1;
end;
$$;
reset role;

set local role service_role;
select public.phase3_store_register_payment((select order_id from store_fixture_checkpoint where actor = 1),
  'synthetic','order-mismatch',5700,'INR');
do $$
begin
  if public.phase3_store_record_capture('synthetic','order-mismatch','capture-mismatch','event-mismatch',5699,'INR')->>'reason'
    is distinct from 'amount_or_currency_mismatch'
  then raise exception 'An incorrectly captured amount did not enter reconciliation'; end if;
end;
$$;
reset role;

do $$
begin
  if (select status from private.phase3_store_orders where id = (select order_id from store_fixture_checkpoint where actor = 1)) <> 'review_required'
    or (select sum(committed) from private.phase3_store_batches) <> 1
    or (select sum(reserved) from private.phase3_store_batches) <> 0
  then raise exception 'Mismatched capture committed or retained stock'; end if;
end;
$$;

set local role authenticated;
set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000002","session_id":"30000000-0000-4000-8000-000000000002","aal":"aal1"}';
do $$
declare
  history jsonb := public.phase3_store_payments();
  own_order uuid := (select f.order_id from store_fixture_checkpoint f where f.actor = 2);
begin
  if jsonb_array_length(history) is distinct from 2
    or (select count(*) from jsonb_array_elements(history) item where item->>'status' = 'verified') is distinct from 1::bigint
    or exists (select 1 from jsonb_array_elements(history) item where (item->>'orderId')::uuid is distinct from own_order)
    or history::text like '%synthetic%' or history::text like '%event-%' or history::text like '%capture-%'
    or has_table_privilege(current_user,'private.phase3_store_payment_captures','select')
  then raise exception 'Commerce payment history leaked records or provider references'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"30000000-0000-4000-8000-000000000004","session_id":"30000000-0000-4000-8000-000000000004","aal":"aal2","amr":[{"method":"totp"}]}';
do $$
begin
  begin
    perform public.phase3_store_payments();
    raise exception 'A catalogue operator without a customer profile read personal payment history';
  exception when insufficient_privilege then null; end;
end;
$$;
reset role;

set local role anon;
do $$
begin
  if has_function_privilege(current_user,'public.phase3_store_payments()','execute') then
    raise exception 'Anonymous payment history privilege was granted';
  end if;
end;
$$;
reset role;

rollback;
