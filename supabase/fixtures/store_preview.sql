-- Opt-in synthetic catalogue for the Ayuzee V2 development project.
-- Requires the existing V2 synthetic doctor fixture. Run separately from migrations.
begin;

do $$
begin
  if not exists (select 1 from public.profiles where id = '4cc873b8-ae04-4a2c-b607-192187e0de24'
    and display_name = 'Ayuzee V2 Test Doctor') then
    raise exception 'Ayuzee V2 development fixture account is required';
  end if;
  if exists (select 1 from private.phase3_store_checkout_config where enabled) then
    raise exception 'The catalogue preview requires checkout to be disabled';
  end if;
end;
$$;

insert into private.phase3_store_warehouses(id,name,active)
values ('31400000-0000-4000-8000-000000000100','V2 sample inventory',true)
on conflict (id) do nothing;

with items(idx,slug,name,category,formulation,classification,featured) as (
  values
    (1,'sample-herbal-wellness-oil','Sample herbal wellness oil','Herbal oils','Oils','general_sale',true),
    (2,'sample-herbal-powder','Sample herbal powder','Wellness','Powders','general_sale',true),
    (3,'sample-botanical-formulation','Sample botanical formulation','Ayurvedic medicines','Tablets and capsules','prescription_required',false),
    (4,'sample-personal-care-oil','Sample personal care oil','Personal care','Oils','general_sale',false),
    (5,'sample-body-care-powder','Sample body care powder','Personal care','Powders','general_sale',false)
)
insert into private.phase3_store_products
(id,slug,name,description,brand,manufacturer,category,formulation,purchase_eligibility,review_status,reviewed_at,reviewed_by,publication_status,featured)
select ('31400000-0000-4000-8000-' || lpad(idx::text,12,'0'))::uuid,
  slug,name,'Synthetic catalogue entry for testing the Ayuzee V2 store. No product is supplied.',
  'V2 preview','Synthetic manufacturer',category,formulation,classification,
  'approved',now(),'4cc873b8-ae04-4a2c-b607-192187e0de24','published',featured
from items on conflict (id) do nothing;

with skus(idx,product,pack_size,price_minor) as (
  values (11,1,'100 ml',34900),(12,1,'200 ml',62000),(13,2,'100 g',24900),
         (14,3,'30 tablets',49900),(15,4,'100 ml',29900),(16,5,'50 g',18900)
)
insert into private.phase3_store_variants
(id,product_id,sku,pack_size,price_minor,active,min_shelf_life_days)
select ('31400000-0000-4000-8000-' || lpad(idx::text,12,'0'))::uuid,
  ('31400000-0000-4000-8000-' || lpad(product::text,12,'0'))::uuid,
  'V2-SAMPLE-' || idx,pack_size,price_minor,true,7
from skus on conflict (id) do nothing;

with received as (
  insert into private.phase3_store_batches(id,variant_id,warehouse_id,batch_number,expires_on,status,on_hand)
  select ('31400000-0000-4000-8000-' || lpad((s+100)::text,12,'0'))::uuid,
    ('31400000-0000-4000-8000-' || lpad(s::text,12,'0'))::uuid,
    '31400000-0000-4000-8000-000000000100','V2-SAMPLE-' || s,
    (now() at time zone 'Asia/Kolkata')::date+365,'sellable',10
  from generate_series(11,15) s
  on conflict (id) do nothing returning id,on_hand
)
insert into private.phase3_store_batch_movements(batch_id,actor_id,on_hand_delta,reason)
select id,'4cc873b8-ae04-4a2c-b607-192187e0de24',on_hand,'Synthetic V2 preview stock'
from received;

commit;
