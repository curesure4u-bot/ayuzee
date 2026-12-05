-- Match the stock lock order used by reservations, expiry, capture and inventory operations.
create or replace function private.phase3_store_admin_variant_save(product_id uuid, variant_id uuid, details jsonb)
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
  perform pg_advisory_xact_lock(403235, 1);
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
