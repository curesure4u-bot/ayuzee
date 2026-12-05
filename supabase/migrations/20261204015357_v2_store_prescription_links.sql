-- Trusted reviewers can link specific issued prescription items to exact store variants.
-- A link supports discovery only. It grants no dispensing authority.
create table private.phase3_store_prescription_links (
  prescription_item_id uuid not null references public.prescription_items(id) on delete restrict,
  variant_id uuid not null references private.phase3_store_variants(id) on delete restrict,
  reviewed_by uuid not null references public.profiles(id) on delete restrict,
  reviewed_at timestamptz not null default now(),
  revoked_at timestamptz check (revoked_at >= reviewed_at),
  primary key (prescription_item_id, variant_id)
);
alter table private.phase3_store_prescription_links enable row level security;
revoke all on private.phase3_store_prescription_links from public, anon, authenticated, service_role;
grant select, insert on private.phase3_store_prescription_links to service_role;
grant update (revoked_at) on private.phase3_store_prescription_links to service_role;
create index phase3_store_prescription_links_variant_idx on private.phase3_store_prescription_links(variant_id);

create function private.phase3_store_prescription_options()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if private.phase3_store_identity() is null or not private.has_role('patient') then
    raise exception 'Patient access is required' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', item.id,
      'reference', item.prescription_reference,
      'issuedAt', item.issued_at,
      'medicine', item.medicine_name,
      'products', coalesce((
        select jsonb_agg(product.product || jsonb_build_object('available', product.sellable_units > 0)
          order by product.name, product.variant_id)
        from (
          select row.product, row.sellable_units, row.name, row.variant_id
          from private.phase3_store_prescription_links link
          join private.phase3_store_catalogue_rows row on row.variant_id = link.variant_id
          where link.prescription_item_id = item.id and link.revoked_at is null and link.reviewed_at <= now()
          order by row.name, row.variant_id limit 20
        ) product
      ), '[]'::jsonb)
    ) order by item.issued_at desc, item.id)
    from (
      select medicine.id, medicine.medicine_name, rx.prescription_reference, rx.issued_at
      from public.prescription_items medicine
      join public.prescriptions rx on rx.id = medicine.prescription_id
      where rx.publication_status = 'published' and rx.issued_at <= now()
        and private.is_released_encounter_patient(rx.encounter_id)
        and private.can_read_prescription(rx.id)
        and not exists (select 1 from public.prescriptions successor
          where successor.supersedes_prescription_id = rx.id and successor.issued_at <= now())
      order by rx.issued_at desc, medicine.id limit 60
    ) item
  ), '[]'::jsonb);
end;
$$;

create function public.phase3_store_prescription_options()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase3_store_prescription_options(); $$;

revoke all on function private.phase3_store_prescription_options(), public.phase3_store_prescription_options()
  from public, anon, authenticated, service_role;
grant execute on function private.phase3_store_prescription_options(), public.phase3_store_prescription_options()
  to authenticated;
