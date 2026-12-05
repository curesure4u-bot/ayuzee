-- Staff approve consultation fee changes against an existing offering and its current price.
create table private.phase4_consultation_prices (
  id uuid primary key default gen_random_uuid(),
  offering_id uuid not null references public.doctor_services(id),
  submitted_by uuid not null references public.profiles(id),
  previous_fee bigint not null check (previous_fee >= 0),
  proposed_fee bigint not null check (proposed_fee >= 0 and proposed_fee <= 9007199254740991),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  state text not null default 'pending' check (state in ('pending','approved','rejected')),
  submitted_at timestamptz not null default now(),
  decided_by uuid references public.profiles(id),
  decided_at timestamptz,
  check ((state = 'pending' and decided_by is null and decided_at is null)
    or (state <> 'pending' and decided_by is not null and decided_at is not null)),
  check (decided_by is null or decided_by <> submitted_by)
);
alter table private.phase4_consultation_prices enable row level security;
revoke all on private.phase4_consultation_prices from public, anon, authenticated, service_role;
create unique index phase4_one_pending_consultation_price on private.phase4_consultation_prices(offering_id) where state = 'pending';

create function public.phase4_doctor_price_offerings()
returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'name', s.service_name,
    'fee', o.fee_minor_units, 'currency', o.currency, 'proposalState', request.state,
    'proposedFee', request.proposed_fee) order by s.service_name, o.id), '[]'::jsonb)
  from public.doctor_services o
  join public.services s on s.id = o.service_id
  left join lateral (
    select cp.state, cp.proposed_fee from private.phase4_consultation_prices cp
    where cp.offering_id = o.id order by cp.submitted_at desc, cp.id limit 1
  ) request on true
  where s.service_type = 'consultation' and private.is_linked_doctor(o.doctor_id)
    and private.phase4_authorisation_active('doctor', o.doctor_id);
$$;

create function public.phase4_doctor_price_submit(offering_id uuid, expected_fee bigint, proposed_fee bigint)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.live_account_id();
  offer public.doctor_services%rowtype;
  saved uuid;
begin
  select o.* into offer from public.doctor_services o
  join public.services s on s.id = o.service_id and s.service_type = 'consultation'
  where o.id = phase4_doctor_price_submit.offering_id for update of o;
  if actor is null or offer.id is null or not private.is_linked_doctor(offer.doctor_id)
    or not private.phase4_authorisation_active('doctor', offer.doctor_id)
  then raise exception 'Offering unavailable' using errcode = '42501'; end if;
  if expected_fee is distinct from offer.fee_minor_units
    or exists (select 1 from private.phase4_consultation_prices p where p.offering_id = offer.id and p.state = 'pending')
  then raise exception 'Offering or pending proposal changed' using errcode = '40001'; end if;
  if proposed_fee is null or proposed_fee = expected_fee or proposed_fee < 0 or proposed_fee > 9007199254740991
  then raise exception 'A different valid fee is required' using errcode = '22023'; end if;
  insert into private.phase4_consultation_prices(offering_id, submitted_by, previous_fee, proposed_fee, currency)
    values(offer.id, actor, offer.fee_minor_units, proposed_fee, offer.currency) returning id into saved;
  insert into private.audit_log(actor_user_id, action, entity_type, entity_id)
    values(actor, 'phase4_consultation_fee_proposed', 'consultation_price', saved);
  return saved;
end;
$$;

create function public.phase4_admin_price_queue(actor_user_id uuid, actor_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare actor uuid := private.phase4_require_admin_actor(actor_user_id, actor_session_id);
begin
  if not private.phase4_admin_scope(actor, 'healthcare_operations') then
    raise exception 'Pricing review unavailable' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', p.id, 'name', s.service_name, 'doctorName', d.full_name,
      'fee', p.previous_fee, 'proposedFee', p.proposed_fee, 'currency', p.currency) order by p.submitted_at, p.id)
    from (select * from private.phase4_consultation_prices where state = 'pending' order by submitted_at, id limit 100) p
    join public.doctor_services o on o.id = p.offering_id
    join public.services s on s.id = o.service_id
    join public.doctor_profiles d on d.id = o.doctor_id
  ), '[]'::jsonb);
end;
$$;

create function public.phase4_admin_price_decide(actor_user_id uuid, actor_session_id uuid,
  proposal_id uuid, decision text, reason text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := private.phase4_require_admin_actor(actor_user_id, actor_session_id);
  proposal private.phase4_consultation_prices%rowtype;
  offer public.doctor_services%rowtype;
begin
  if not private.phase4_admin_scope(actor, 'healthcare_operations') then
    raise exception 'Pricing review unavailable' using errcode = '42501';
  end if;
  if decision is null or decision not in ('approve','reject') or length(btrim(coalesce(reason,''))) not between 5 and 800 then
    raise exception 'Decision needs a reason' using errcode = '22023';
  end if;
  select * into proposal from private.phase4_consultation_prices p where p.id = proposal_id for update;
  if proposal.id is null or proposal.state <> 'pending' then
    raise exception 'Proposal is no longer pending' using errcode = '40001';
  end if;
  if actor = proposal.submitted_by then raise exception 'Self review unavailable' using errcode = '42501'; end if;
  if decision = 'approve' then
    select * into offer from public.doctor_services o where o.id = proposal.offering_id for update;
    if offer.fee_minor_units is distinct from proposal.previous_fee or offer.currency is distinct from proposal.currency then
      raise exception 'The approved fee has changed' using errcode = '40001';
    end if;
    if not exists (select 1 from public.doctor_profiles d join public.profiles p on p.id = d.user_id
      join private.account_roles r on r.user_id = d.user_id and r.role = 'doctor' and r.revoked_at is null
      where d.id = offer.doctor_id and d.user_id = proposal.submitted_by and d.verification_status = 'verified'
        and d.account_status = 'active' and p.account_status = 'active') or not private.phase4_authorisation_active('doctor', offer.doctor_id) then
      raise exception 'Doctor authorisation unavailable' using errcode = '42501';
    end if;
    update public.doctor_services set fee_minor_units = proposal.proposed_fee where id = offer.id;
  end if;
  update private.phase4_consultation_prices set state = case decision when 'approve' then 'approved' else 'rejected' end,
    decided_by = actor, decided_at = now() where id = proposal.id;
  insert into private.audit_log(actor_user_id, action, entity_type, entity_id)
    values(actor, 'phase4_consultation_fee_' || decision, 'consultation_price', proposal.id);
  insert into public.notifications(recipient_user_id, notification_type, message)
    values(proposal.submitted_by, 'phase4_consultation_fee_' || decision,
      case decision when 'approve' then 'Your consultation price proposal was approved.' else 'Your consultation price proposal was rejected.' end);
end;
$$;

revoke execute on function public.phase4_doctor_price_offerings(), public.phase4_doctor_price_submit(uuid,bigint,bigint),
  public.phase4_admin_price_queue(uuid,uuid), public.phase4_admin_price_decide(uuid,uuid,uuid,text,text)
from public, anon, authenticated, service_role;
grant execute on function public.phase4_doctor_price_offerings(), public.phase4_doctor_price_submit(uuid,bigint,bigint) to authenticated;
grant execute on function public.phase4_admin_price_queue(uuid,uuid), public.phase4_admin_price_decide(uuid,uuid,uuid,text,text) to service_role;
