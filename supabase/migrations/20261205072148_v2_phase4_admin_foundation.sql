-- The trusted admin gateway owns access-provider and signed JWT verification.
-- These RPCs independently verify the exact live Supabase session and effective administrative grants.
create function private.phase4_require_admin_actor(actor_user_id uuid, actor_session_id uuid)
returns uuid language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from auth.users u
    join public.profiles p on p.id = u.id and p.account_status = 'active'
    join auth.sessions s on s.user_id = u.id and s.id = actor_session_id
    join auth.mfa_factors factor on factor.id = s.factor_id and factor.user_id = u.id
    where u.id = actor_user_id and u.email_confirmed_at is not null
      and u.deleted_at is null and not u.is_anonymous and (u.banned_until is null or u.banned_until <= now())
      and (s.not_after is null or s.not_after > now()) and s.aal::text = 'aal2'
      and factor.factor_type::text = 'totp' and factor.status::text = 'verified'
      and exists (select 1 from auth.mfa_amr_claims method where method.session_id = s.id
        and method.authentication_method = 'totp')
      and exists (
        select 1 from private.account_roles r where r.user_id = u.id and r.revoked_at is null
          and (r.role = 'admin' or right(r.role, 6) = '_admin')
      )
  ) then
    raise exception 'Admin access is unavailable' using errcode = '42501';
  end if;
  return actor_user_id;
end;
$$;

create function private.phase4_admin_scope(actor uuid, access_scope text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (select 1 from private.account_roles r
    where r.user_id = actor and r.revoked_at is null and (
      r.role in ('admin', 'super_admin') or (
        case access_scope
          when 'doctor_review' then r.role in ('doctor_admin', 'ayush_admin')
          when 'therapist_review' then r.role = 'ayush_admin'
          when 'healthcare_operations' then r.role = 'ayush_admin'
          when 'store_orders' then r.role = 'orders_admin'
          else false end
      )
    ));
$$;

-- Credential evidence stays in the existing practitioner tables. This records actual submitted work
-- separately from a profile's default pending verification status.
create table private.phase4_practitioner_reviews (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid unique references public.doctor_profiles(id) on delete restrict,
  therapist_id uuid unique references private.phase2_therapist_profiles(id) on delete restrict,
  submission_reference text not null unique check (length(btrim(submission_reference)) between 1 and 180),
  submitted_at timestamptz not null default statement_timestamp(),
  state text not null default 'submitted' check (state in ('submitted','action_required')),
  revision integer not null default 0 check (revision >= 0),
  correction_reason text check (length(btrim(correction_reason)) between 1 and 1000),
  correction_by uuid references public.profiles(id) on delete restrict,
  correction_at timestamptz,
  check (num_nonnulls(doctor_id, therapist_id) = 1),
  check ((state = 'submitted' and num_nonnulls(correction_reason, correction_by, correction_at) = 0)
    or (state = 'action_required' and num_nonnulls(correction_reason, correction_by, correction_at) = 3))
);

alter table private.phase4_practitioner_reviews enable row level security;
revoke all on private.phase4_practitioner_reviews from public, anon, authenticated, service_role;
grant insert (doctor_id, therapist_id, submission_reference) on private.phase4_practitioner_reviews to service_role;
create index phase4_practitioner_reviews_submission_idx
  on private.phase4_practitioner_reviews(state, submitted_at, id);

create view private.phase4_practitioner_application_rows with (security_invoker = true) as
select review.id as review_id, 'doctor'::text as kind, d.id, d.user_id, d.full_name as name,
  review.state as status, review.revision, review.submitted_at
from private.phase4_practitioner_reviews review
join public.doctor_profiles d on d.id = review.doctor_id
join public.profiles p on p.id = d.user_id and p.account_status = 'active'
where d.verification_status = 'pending' and d.account_status = 'active'
  and review.submitted_at <= now()
union all
select review.id, 'therapist'::text, t.id, t.user_id, p.display_name, review.state, review.revision, review.submitted_at
from private.phase4_practitioner_reviews review
join private.phase2_therapist_profiles t on t.id = review.therapist_id
join public.profiles p on p.id = t.user_id and p.account_status = 'active'
where t.verification_status = 'pending' and t.account_status = 'active'
  and review.submitted_at <= now();

revoke all on private.phase4_practitioner_application_rows from public, anon, authenticated, service_role;

create function private.phase4_practitioner_application_data(request_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id', item.id, 'kind', item.kind, 'name', item.name, 'status', item.status,
    'revision', item.revision, 'canApprove', false,
    'authority', registration.registration_authority,
    'registryStatus', case
      when item.kind <> 'doctor' then null
      when registration.id is null then 'not_recorded'
      when registration.expires_on < (now() at time zone 'Asia/Kolkata')::date then 'expired'
      when registration.verified_at <= now() and registration.verified_by is not null then 'verified'
      else 'pending' end,
    'checks', jsonb_build_array(
      jsonb_build_object('id','identity','label','Active and confirmed account','complete',
        exists (select 1 from auth.users u where u.id = item.user_id and u.email_confirmed_at is not null
          and u.deleted_at is null and not u.is_anonymous and (u.banned_until is null or u.banned_until <= now())))
    ) || case when item.kind = 'doctor' then jsonb_build_array(
      jsonb_build_object('id','registration','label','Verified and current registration','complete',
        coalesce(registration.verified_at <= now() and registration.verified_by is not null
          and registration.expires_on >= (now() at time zone 'Asia/Kolkata')::date, false)),
      jsonb_build_object('id','qualification','label','Verified qualification recorded','complete',
        item.kind = 'doctor' and exists (select 1 from public.doctor_qualifications q
          where q.doctor_id = item.id and q.verification_status = 'verified'))
    ) else '[]'::jsonb end
  ))
  from private.phase4_practitioner_application_rows item
  left join lateral (
    select r.id, r.registration_authority, r.verified_at, r.verified_by, r.expires_on
    from private.doctor_registrations r
    where item.kind = 'doctor' and r.doctor_id = item.id
    order by (r.verified_at <= now() and r.verified_by is not null
      and r.expires_on >= (now() at time zone 'Asia/Kolkata')::date) desc nulls last,
      r.verified_at desc nulls last, r.expires_on desc nulls last, r.id
    limit 1
  ) registration on true
  where item.review_id = request_id;
$$;

create function public.phase4_practitioner_queue(actor_user_id uuid, actor_session_id uuid, practitioner_role text default null)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := private.phase4_require_admin_actor(actor_user_id, actor_session_id);
  doctor_access boolean := private.phase4_admin_scope(actor, 'doctor_review');
  therapist_access boolean := private.phase4_admin_scope(actor, 'therapist_review');
begin
  if practitioner_role is not null and practitioner_role not in ('doctor','therapist') then
    raise exception 'Unknown practitioner type' using errcode = '22023';
  end if;
  if not (doctor_access or therapist_access)
    or (practitioner_role = 'doctor' and not doctor_access)
    or (practitioner_role = 'therapist' and not therapist_access) then
    raise exception 'Practitioner review is unavailable' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(jsonb_build_object('id', q.id, 'name', q.name, 'kind', q.kind, 'status', q.status)
      order by q.submitted_at, q.id)
    from (select a.* from private.phase4_practitioner_application_rows a
      where (practitioner_role is null or a.kind = practitioner_role)
        and ((a.kind = 'doctor' and doctor_access) or (a.kind = 'therapist' and therapist_access))
      order by a.submitted_at, a.id limit 40) q
  ), '[]'::jsonb);
end;
$$;

create function public.phase4_practitioner_review(actor_user_id uuid, actor_session_id uuid,
  practitioner_role text, practitioner_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := private.phase4_require_admin_actor(actor_user_id, actor_session_id);
  request_id uuid;
begin
  if practitioner_role is null or practitioner_role not in ('doctor','therapist') or practitioner_id is null then
    raise exception 'Invalid practitioner application' using errcode = '22023';
  end if;
  if not private.phase4_admin_scope(actor, practitioner_role || '_review') then
    raise exception 'Practitioner review is unavailable' using errcode = '42501';
  end if;

  select a.review_id into request_id from private.phase4_practitioner_application_rows a
  where a.kind = practitioner_role and a.id = practitioner_id;
  return private.phase4_practitioner_application_data(request_id);
end;
$$;

create function public.phase4_practitioner_request_correction(actor_user_id uuid, actor_session_id uuid,
  practitioner_role text, practitioner_id uuid, expected_revision integer, reason text)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := private.phase4_require_admin_actor(actor_user_id, actor_session_id);
  candidate uuid;
  request_row private.phase4_practitioner_reviews%rowtype;
begin
  if practitioner_role is null or practitioner_role not in ('doctor','therapist') or practitioner_id is null
    or expected_revision is null or expected_revision < 0 or length(btrim(coalesce(reason,''))) not between 1 and 1000
  then raise exception 'A current application and correction reason are required' using errcode = '22023'; end if;
  if not private.phase4_admin_scope(actor, practitioner_role || '_review') then
    raise exception 'Practitioner review is unavailable' using errcode = '42501';
  end if;

  if practitioner_role = 'doctor' then
    select d.user_id into candidate from public.doctor_profiles d where d.id = practitioner_id
      and d.verification_status = 'pending' and d.account_status = 'active' for update;
  else
    select t.user_id into candidate from private.phase2_therapist_profiles t where t.id = practitioner_id
      and t.verification_status = 'pending' and t.account_status = 'active' for update;
  end if;
  if candidate is null or candidate = actor then
    raise exception 'Practitioner review is unavailable' using errcode = '42501';
  end if;
  perform 1 from public.profiles p where p.id = candidate and p.account_status = 'active' for share;
  if not found then raise exception 'Practitioner review is unavailable' using errcode = '42501'; end if;

  select r.* into request_row from private.phase4_practitioner_reviews r
  where (case practitioner_role when 'doctor' then r.doctor_id else r.therapist_id end) = practitioner_id
    and r.submitted_at <= now()
  for update;
  if not found then raise exception 'Practitioner review is unavailable' using errcode = '42501'; end if;
  if request_row.revision <> expected_revision then
    raise exception 'Application changed. Reload it before reviewing.' using errcode = '40001';
  end if;
  if request_row.state <> 'submitted' then
    raise exception 'Application is not open to a new correction request' using errcode = '23514';
  end if;

  update private.phase4_practitioner_reviews r set state = 'action_required', revision = r.revision + 1,
    correction_reason = btrim(reason), correction_by = actor, correction_at = statement_timestamp()
  where r.id = request_row.id;
  insert into private.audit_log(actor_user_id, action, entity_type, entity_id)
    values(actor, 'phase4_practitioner_correction_requested', 'practitioner_review', request_row.id);

  return private.phase4_practitioner_application_data(request_row.id);
end;
$$;

create function public.phase4_admin_overview(actor_user_id uuid, actor_session_id uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := private.phase4_require_admin_actor(actor_user_id, actor_session_id);
  doctor_access boolean := private.phase4_admin_scope(actor, 'doctor_review');
  therapist_access boolean := private.phase4_admin_scope(actor, 'therapist_review');
  care_access boolean := private.phase4_admin_scope(actor, 'healthcare_operations');
  order_access boolean := private.phase4_admin_scope(actor, 'store_orders');
  today date := (now() at time zone 'Asia/Kolkata')::date;
  start_today timestamptz := today::timestamp at time zone 'Asia/Kolkata';
  end_today timestamptz := (today + 1)::timestamp at time zone 'Asia/Kolkata';
  pending_doctors bigint;
  pending_therapists bigint;
  active_doctors bigint;
  active_therapists bigint;
  today_appointments bigint;
  pending_orders bigint;
  inbox jsonb := '[]'::jsonb;
  attention jsonb := '[]'::jsonb;
  activity jsonb := '[]'::jsonb;
  applications jsonb := '[]'::jsonb;
begin
  if doctor_access then
    select count(*) into pending_doctors from private.phase4_practitioner_application_rows a
      where a.kind = 'doctor' and a.status = 'submitted';
    select count(*) into active_doctors from public.doctor_profiles d
      join public.profiles p on p.id = d.user_id and p.account_status = 'active'
      where d.verification_status = 'verified' and d.account_status = 'active'
        and exists (select 1 from private.account_roles r where r.user_id = d.user_id
          and r.role = 'doctor' and r.revoked_at is null);
    inbox := inbox || jsonb_build_array(jsonb_build_object('kind','doctor','label','Doctor applications','count',pending_doctors));
    attention := attention || jsonb_build_array(jsonb_build_object('label','Doctor credentials expiring within 30 days',
      'severity','warning','count',(
      select count(distinct r.doctor_id) from private.doctor_registrations r
      join public.doctor_profiles d on d.id = r.doctor_id
      where d.verification_status = 'verified' and d.account_status = 'active'
        and r.verified_at <= now() and r.verified_by is not null
        and r.expires_on between today and today + 30
    )));
  end if;

  if therapist_access then
    select count(*) into pending_therapists from private.phase4_practitioner_application_rows a
      where a.kind = 'therapist' and a.status = 'submitted';
    select count(*) into active_therapists from private.phase2_therapist_profiles t
      join public.profiles p on p.id = t.user_id and p.account_status = 'active'
      where t.verification_status = 'verified' and t.account_status = 'active'
        and exists (select 1 from private.account_roles r where r.user_id = t.user_id
          and r.role = 'therapist' and r.revoked_at is null);
    inbox := inbox || jsonb_build_array(jsonb_build_object('kind','therapist','label','Therapist applications','count',pending_therapists));
  end if;

  if doctor_access or therapist_access then
    applications := public.phase4_practitioner_queue(actor_user_id, actor_session_id);
  end if;

  if care_access then
    select count(*) into today_appointments from public.appointments a
      where a.scheduled_start_at >= start_today and a.scheduled_start_at < end_today
        and a.confirmed_at is not null and a.status in ('confirmed','in_progress','completed');
    activity := activity || jsonb_build_array(jsonb_build_object('label','Visits completed today','count',(
      select count(*) from public.appointments a
      where a.status = 'completed' and a.completed_at >= start_today and a.completed_at < end_today
    )));
  end if;

  if order_access then
    select count(*) into pending_orders from private.phase3_store_orders o
    where o.status in ('pending_payment','confirmed','review_required');
    attention := attention || jsonb_build_array(jsonb_build_object('label','Store orders requiring reconciliation',
      'severity','warning','count',(select count(*) from private.phase3_store_orders o where o.status = 'review_required')));
    activity := activity || jsonb_build_array(jsonb_build_object('label','Verified Store payments today','count',(
      select count(*) from private.phase3_store_payment_captures c
      where c.status = 'applied' and c.recorded_at >= start_today and c.recorded_at < end_today
    )));
  end if;

  return jsonb_build_object(
    'pendingApprovals', case when doctor_access or therapist_access then coalesce(pending_doctors,0) + coalesce(pending_therapists,0) end,
    'activePractitioners', case when doctor_access or therapist_access then coalesce(active_doctors,0) + coalesce(active_therapists,0) end,
    'appointmentsToday', today_appointments, 'openStoreOrders', pending_orders,
    'inbox', inbox, 'attention', attention, 'activity', activity, 'applications', applications
  );
end;
$$;

revoke all on function private.phase4_require_admin_actor(uuid,uuid), private.phase4_admin_scope(uuid,text),
  private.phase4_practitioner_application_data(uuid), public.phase4_admin_overview(uuid,uuid),
  public.phase4_practitioner_queue(uuid,uuid,text), public.phase4_practitioner_review(uuid,uuid,text,uuid),
  public.phase4_practitioner_request_correction(uuid,uuid,text,uuid,integer,text)
from public, anon, authenticated, service_role;
grant execute on function public.phase4_admin_overview(uuid,uuid), public.phase4_practitioner_queue(uuid,uuid,text),
  public.phase4_practitioner_review(uuid,uuid,text,uuid),
  public.phase4_practitioner_request_correction(uuid,uuid,text,uuid,integer,text) to service_role;
