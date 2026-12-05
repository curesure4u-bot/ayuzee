-- Practitioner dashboard read model. Care transactions and practitioner settlement flows are separate.
create table private.phase2_therapist_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete restrict,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected', 'revoked')),
  account_status text not null default 'active' check (account_status in ('active', 'inactive'))
);

create trigger phase2_therapist_preserve_account before update of user_id on private.phase2_therapist_profiles
for each row execute function private.preserve_account_link();

create table private.phase2_treatment_programmes (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient_profiles(id) on delete restrict,
  doctor_id uuid,
  appointment_id uuid,
  therapist_id uuid references private.phase2_therapist_profiles(id) on delete restrict,
  title text not null check (length(btrim(title)) between 1 and 200),
  source text not null,
  status text not null check (status in ('awaiting_selection', 'referred', 'active', 'completed', 'cancelled', 'declined')),
  instructions text check (length(instructions) <= 12000),
  total_sessions integer not null check (total_sessions between 1 and 40),
  created_at timestamptz not null default now(),
  unique (id, total_sessions),
  foreign key (appointment_id, patient_id, doctor_id) references public.appointments(id, patient_id, doctor_id)
    on delete restrict,
  check ((source = 'doctor_referral' and appointment_id is not null and doctor_id is not null)
    or (source = 'direct_booking' and appointment_id is null and doctor_id is null)),
  check (status <> 'awaiting_selection' or therapist_id is null),
  check (status not in ('referred', 'active', 'completed', 'declined') or therapist_id is not null)
);

comment on column private.phase2_treatment_programmes.instructions is
  'Participant-visible care instructions. Do not store internal clinician notes here.';

create trigger phase2_programme_requires_care before insert or update of appointment_id on private.phase2_treatment_programmes
for each row execute function private.require_confirmed_care();

create index phase2_programmes_patient_idx on private.phase2_treatment_programmes(patient_id, created_at desc);
create index phase2_programmes_doctor_idx on private.phase2_treatment_programmes(doctor_id, created_at desc) where doctor_id is not null;
create index phase2_programmes_therapist_idx on private.phase2_treatment_programmes(therapist_id, created_at desc) where therapist_id is not null;
create index phase2_programmes_appointment_idx on private.phase2_treatment_programmes(appointment_id) where appointment_id is not null;

create table private.phase2_therapy_sessions (
  id uuid primary key default gen_random_uuid(),
  programme_id uuid not null,
  total_sessions integer not null,
  session_number integer not null,
  status text not null check (status in ('scheduled', 'in_progress', 'completed', 'cancelled', 'no_show')),
  starts_at timestamptz not null check (isfinite(starts_at)),
  ends_at timestamptz not null check (isfinite(ends_at) and ends_at > starts_at),
  started_at timestamptz check (isfinite(started_at)),
  completed_at timestamptz check (isfinite(completed_at)),
  location text check (length(location) <= 200),
  patient_summary text check (length(patient_summary) <= 12000),
  released_at timestamptz check (isfinite(released_at)),
  foreign key (programme_id, total_sessions) references private.phase2_treatment_programmes(id, total_sessions)
    on delete restrict,
  unique (programme_id, session_number),
  check (session_number between 1 and total_sessions),
  check (status not in ('in_progress', 'completed') or started_at is not null),
  check ((status = 'completed') = (completed_at is not null)),
  check (completed_at is null or completed_at >= started_at),
  check (released_at is null or (completed_at is not null and released_at >= completed_at
    and nullif(btrim(patient_summary), '') is not null))
);

create index phase2_sessions_start_idx on private.phase2_therapy_sessions(programme_id, starts_at);

alter table private.phase2_therapist_profiles enable row level security;
alter table private.phase2_treatment_programmes enable row level security;
alter table private.phase2_therapy_sessions enable row level security;
revoke all on private.phase2_therapist_profiles, private.phase2_treatment_programmes,
  private.phase2_therapy_sessions from public, anon, authenticated, service_role;
grant select, insert on private.phase2_therapist_profiles,
  private.phase2_treatment_programmes, private.phase2_therapy_sessions to service_role;
grant update (verification_status, account_status) on private.phase2_therapist_profiles to service_role;

create function private.phase2_dashboard_actor(role_name text)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  actor uuid := private.live_account_id();
begin
  if actor is null or role_name is null or role_name not in ('doctor', 'therapist', 'patient')
    or not private.has_role(role_name) then
    raise exception 'Workspace access is unavailable' using errcode = '42501';
  end if;
  if (auth.jwt() ->> 'aal') is distinct from 'aal2' and exists (
    select 1 from auth.mfa_factors factor
    where factor.user_id = actor and factor.factor_type = 'totp' and factor.status = 'verified'
  ) then
    raise exception 'Workspace access is unavailable' using errcode = '42501';
  end if;
  return actor;
end;
$$;

create function private.phase2_dashboard_participant(role_name text)
returns uuid
language plpgsql stable security definer set search_path = ''
as $$
declare
  actor uuid := private.phase2_dashboard_actor(role_name);
  record_id uuid;
begin
  case role_name
    when 'doctor' then
      select d.id into record_id from public.doctor_profiles d
        where d.user_id = actor and private.is_linked_doctor(d.id);
    when 'therapist' then
      select t.id into record_id from private.phase2_therapist_profiles t
        where t.user_id = actor and t.account_status = 'active' and t.verification_status = 'verified';
    when 'patient' then
      select p.id into record_id from public.patient_profiles p
        where p.user_id = actor and private.is_linked_patient(p.id);
  end case;
  return record_id;
end;
$$;

create view private.phase2_dashboard_visits with (security_invoker = true) as
select
  'doctor'::text as role_name, a.doctor_id as practitioner_id, a.patient_id, a.id,
  a.scheduled_start_at as starts_at, a.scheduled_end_at as ends_at, a.completed_at, a.status,
  jsonb_build_object(
    'id', a.id, 'patient', person.full_name, 'service', a.service_snapshot,
    'startsAt', a.scheduled_start_at, 'endsAt', a.scheduled_end_at,
    'status', a.status, 'location', a.clinic_snapshot
  ) as card
from public.appointments a
join public.patient_profiles person on person.id = a.patient_id
where a.confirmed_at is not null
union all
select
  'therapist'::text, programme.therapist_id, programme.patient_id, s.id,
  s.starts_at, s.ends_at, s.completed_at, s.status,
  jsonb_strip_nulls(jsonb_build_object(
    'id', s.id, 'patient', person.full_name, 'service', programme.title,
    'startsAt', s.starts_at, 'endsAt', s.ends_at, 'status', s.status, 'location', s.location,
    'programmeId', programme.id, 'sessionNumber', s.session_number,
    'totalSessions', programme.total_sessions, 'referrer', doctor.full_name
  ))
from private.phase2_therapy_sessions s
join private.phase2_treatment_programmes programme on programme.id = s.programme_id
join public.patient_profiles person on person.id = programme.patient_id
left join public.doctor_profiles doctor on doctor.id = programme.doctor_id
where programme.status in ('active', 'completed', 'cancelled');
revoke all on private.phase2_dashboard_visits from public, anon, authenticated, service_role;

create function private.phase2_programmes(role_name text, programme_id uuid default null, status_name text default null)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  participant uuid := private.phase2_dashboard_participant(role_name);
begin
  if status_name is not null
    and status_name not in ('awaiting_selection', 'referred', 'active', 'completed', 'cancelled', 'declined')
  then raise exception 'Unsupported programme status' using errcode = '22023'; end if;

  return coalesce((
    select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
      'id', p.id, 'title', p.title, 'status', p.status, 'patient', patient.full_name,
      'source', p.source, 'referrer', doctor.full_name, 'therapist', therapist_account.display_name,
      'instructions', case when role_name <> 'therapist' or p.status in ('active', 'completed', 'cancelled') then p.instructions end,
      'total', p.total_sessions,
      'completed', (select count(*) from private.phase2_therapy_sessions s where s.programme_id = p.id and s.status = 'completed'),
      'sessions', coalesce((
        select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
          'id', session.id, 'number', session.session_number, 'status', session.status,
          'startsAt', session.starts_at, 'endsAt', session.ends_at,
          'summary', case when session.released_at is not null and session.released_at <= now() then session.patient_summary end
        )) order by session.session_number)
        from (
          select s.* from private.phase2_therapy_sessions s
          where s.programme_id = p.id and p.status in ('active', 'completed', 'cancelled')
          order by s.session_number
        ) session
      ), '[]'::jsonb)
    )) order by p.created_at desc, p.id)
    from (
      select candidate.* from private.phase2_treatment_programmes candidate
      where (case role_name when 'doctor' then candidate.doctor_id when 'therapist' then candidate.therapist_id else candidate.patient_id end) = participant
        and (phase2_programmes.programme_id is null or candidate.id = phase2_programmes.programme_id)
        and (status_name is null or candidate.status = status_name)
      order by candidate.created_at desc, candidate.id limit 30
    ) p
    join public.patient_profiles patient on patient.id = p.patient_id
    left join public.doctor_profiles doctor on doctor.id = p.doctor_id
    left join private.phase2_therapist_profiles therapist on therapist.id = p.therapist_id
    left join public.profiles therapist_account on therapist_account.id = therapist.user_id
  ), '[]'::jsonb);
end;
$$;

create function private.phase2_dashboard_schedule(role_name text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  participant uuid := private.phase2_dashboard_participant(role_name);
begin
  if role_name not in ('doctor','therapist') then
    raise exception 'Workspace access is unavailable' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(visit.card order by visit.starts_at, visit.id)
    from (
      select v.id, v.starts_at, v.card from private.phase2_dashboard_visits v
      where v.role_name = phase2_dashboard_schedule.role_name and v.practitioner_id = participant
        and v.starts_at >= now()
      order by v.starts_at, v.id limit 50
    ) visit
  ), '[]'::jsonb) || coalesce((
    select jsonb_agg(visit.card order by visit.starts_at desc, visit.id) from (
      select v.id, v.starts_at, v.card from private.phase2_dashboard_visits v
      where v.role_name = phase2_dashboard_schedule.role_name and v.practitioner_id = participant
        and v.starts_at < now()
      order by v.starts_at desc, v.id limit 50
    ) visit
  ), '[]'::jsonb);
end;
$$;

create function private.phase2_doctor_patients()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  doctor uuid := private.phase2_dashboard_participant('doctor');
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', item.id, 'name', item.full_name) order by item.full_name, item.id)
    from (
      select p.id, p.full_name from public.patient_profiles p
      where exists (
        select 1 from public.appointments a
        where a.patient_id = p.id and a.doctor_id = doctor and a.confirmed_at is not null
          and a.status in ('confirmed', 'in_progress', 'completed')
      )
      order by p.full_name, p.id limit 100
    ) item
  ), '[]'::jsonb);
end;
$$;

create function private.phase2_therapy_updates()
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  doctor uuid := private.phase2_dashboard_participant('doctor');
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', item.id, 'title', 'Therapy update available',
      'detail', item.title || ' · Session ' || item.session_number,
      'href', '/workspace/doctor/programmes/' || item.programme_id
    ) order by item.released_at desc, item.id)
    from (
      select s.id, s.programme_id, s.released_at, s.session_number, p.title
      from private.phase2_therapy_sessions s
      join private.phase2_treatment_programmes p on p.id = s.programme_id
      where p.doctor_id = doctor and p.status in ('active', 'completed', 'cancelled')
        and s.status = 'completed' and s.released_at is not null and s.released_at <= now()
      order by s.released_at desc, s.id limit 20
    ) item
  ), '[]'::jsonb);
end;
$$;

create function private.phase2_earnings(role_name text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
begin
  if role_name is null or role_name not in ('doctor', 'therapist') then
    raise exception 'Workspace access is unavailable' using errcode = '42501';
  end if;
  perform private.phase2_dashboard_actor(role_name);
  -- Patient charges are not practitioner earnings. No practitioner settlement source exists yet.
  return null;
end;
$$;

create function private.phase2_dashboard(role_name text)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  actor uuid := private.phase2_dashboard_actor(role_name);
  participant uuid := private.phase2_dashboard_participant(role_name);
  day_start timestamptz := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata';
  day_end timestamptz := ((now() at time zone 'Asia/Kolkata')::date + 1)::timestamp at time zone 'Asia/Kolkata';
  practitioner_name text;
  counts jsonb;
  rating jsonb;
  schedule jsonb;
  next_visit jsonb;
  queue jsonb := '[]'::jsonb;
begin
  if role_name not in ('doctor', 'therapist') then
    raise exception 'Workspace access is unavailable' using errcode = '42501';
  end if;

  select coalesce(d.full_name, p.display_name) into practitioner_name
  from public.profiles p
  left join public.doctor_profiles d on d.user_id = p.id and role_name = 'doctor'
  where p.id = actor;

  select jsonb_build_object(
    'today', count(*) filter (where v.starts_at >= day_start and v.starts_at < day_end
      and v.status in ('confirmed', 'scheduled', 'in_progress', 'completed')),
    'completedToday', count(*) filter (where v.status = 'completed' and v.completed_at >= day_start and v.completed_at < day_end),
    'patients', case when phase2_dashboard.role_name = 'doctor' then
      count(distinct v.patient_id) filter (where v.status = 'completed')
      else (select count(distinct p.patient_id) from private.phase2_treatment_programmes p
        where p.therapist_id = participant and p.status in ('active', 'completed')) end,
    'completed', count(*) filter (where v.status = 'completed'),
    'active', (select count(*) from private.phase2_treatment_programmes p
      where (case phase2_dashboard.role_name when 'doctor' then p.doctor_id else p.therapist_id end) = participant and p.status = 'active')
  ) into counts
  from private.phase2_dashboard_visits v
  where v.role_name = phase2_dashboard.role_name and v.practitioner_id = participant;

  select coalesce(jsonb_agg(visit.card order by visit.starts_at, visit.id), '[]'::jsonb) into schedule
  from (
    select v.id, v.starts_at, v.card from private.phase2_dashboard_visits v
    where v.role_name = phase2_dashboard.role_name and v.practitioner_id = participant
      and v.starts_at >= day_start and v.starts_at < day_end
      and v.status in ('confirmed', 'scheduled', 'in_progress', 'completed')
    order by v.starts_at, v.id limit 100
  ) visit;

  select v.card into next_visit from private.phase2_dashboard_visits v
  where v.role_name = phase2_dashboard.role_name and v.practitioner_id = participant
    and v.starts_at >= now() and v.status in ('confirmed', 'scheduled')
  order by v.starts_at, v.id limit 1;

  if role_name = 'doctor' then
    select jsonb_build_object('average', r.average_rating, 'count', r.published_review_count) into rating
    from private.doctor_review_totals r where r.doctor_id = participant;
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', item.id, 'title', 'Consultation in progress', 'detail', item.service_snapshot,
      'href', '/workspace/doctor/consultations/' || item.id
    ) order by item.scheduled_start_at desc, item.id), '[]'::jsonb) into queue
    from (
      select a.id, a.service_snapshot, a.scheduled_start_at from public.appointments a
      where a.doctor_id = participant and a.confirmed_at is not null and a.status = 'in_progress'
      order by a.scheduled_start_at desc, a.id limit 20
    ) item;
    queue := queue || private.phase2_therapy_updates();
  else
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', item.id, 'title', 'Referral to review', 'detail', item.title,
      'href', '/workspace/therapist/programmes/' || item.id
    ) order by item.created_at desc, item.id), '[]'::jsonb) into queue
    from (
      select p.id, p.title, p.created_at
      from private.phase2_treatment_programmes p
      where p.therapist_id = participant and p.status = 'referred'
      order by p.created_at desc, p.id limit 20
    ) item;
  end if;

  return jsonb_build_object(
    'identity', jsonb_build_object('name', practitioner_name, 'verified', participant is not null),
    'counts', counts, 'earnings', null, 'next', next_visit, 'schedule', schedule, 'queue', queue,
    'programmes', private.phase2_programmes(role_name, status_name => 'active')
  ) || case when rating is null then '{}'::jsonb else jsonb_build_object('rating', rating) end;
end;
$$;

create function private.phase2_doctor_visit(appointment_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  doctor uuid := private.phase2_dashboard_participant('doctor');
  card jsonb;
  intake public.appointment_intake%rowtype;
  encounter public.clinical_encounters%rowtype;
  summary text;
  follow_up text;
  context jsonb;
begin
  select v.card into card from private.phase2_dashboard_visits v
  where v.role_name = 'doctor' and v.practitioner_id = doctor and v.id = phase2_doctor_visit.appointment_id;
  if not found then return null; end if;

  select i.* into intake from public.appointment_intake i where i.appointment_id = phase2_doctor_visit.appointment_id;
  select e.* into encounter from public.clinical_encounters e
  where e.appointment_id = phase2_doctor_visit.appointment_id and e.practitioner_id = doctor;

  select r.patient_visible_summary, r.follow_up_instructions into summary, follow_up
  from public.treatment_records r
  where r.encounter_id = encounter.id and r.author_practitioner_id = doctor and r.release_status = 'released'
    and r.released_at <= now()
  order by r.released_at desc, r.id limit 1;

  select coalesce(jsonb_agg(jsonb_build_object('label', item.label, 'value', item.value) order by item.seq), '[]'::jsonb)
  into context from (
    values (1, 'Reason for consultation', intake.consultation_reason), (2, 'Reported symptoms', intake.symptoms),
      (3, 'Relevant history', intake.medical_history), (4, 'Reported allergies', intake.allergies),
      (5, 'Current medications', intake.current_medications), (6, 'Patient notes', intake.patient_notes)
  ) item(seq, label, value) where nullif(btrim(item.value), '') is not null;

  return jsonb_strip_nulls(jsonb_build_object(
    'visit', card, 'verified', true, 'revision', 0, 'startedAt', encounter.started_at,
    'completedAt', encounter.completed_at, 'context', context,
    'fields', jsonb_build_object('summary', coalesce(summary, ''), 'followUp', coalesce(follow_up, ''))
  ));
end;
$$;

create function private.phase2_therapy_visit(session_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  therapist uuid := private.phase2_dashboard_participant('therapist');
  card jsonb;
  session private.phase2_therapy_sessions%rowtype;
  programme jsonb;
begin
  select v.card into card from private.phase2_dashboard_visits v
  where v.role_name = 'therapist' and v.practitioner_id = therapist and v.id = phase2_therapy_visit.session_id;
  if not found then return null; end if;

  select s.* into strict session from private.phase2_therapy_sessions s where s.id = phase2_therapy_visit.session_id;
  programme := private.phase2_programmes('therapist', session.programme_id) -> 0;

  return jsonb_strip_nulls(jsonb_build_object(
    'visit', card, 'verified', true, 'revision', 0, 'startedAt', session.started_at,
    'completedAt', session.completed_at, 'programme', programme,
    'fields', jsonb_build_object('summary', case when session.released_at <= now() then session.patient_summary else '' end)
  ));
end;
$$;

create function private.phase2_mark_notice(notice_id uuid)
returns void
language plpgsql volatile security definer set search_path = ''
as $$
declare
  actor uuid := private.live_account_id();
begin
  if actor is null then raise exception 'Notification is unavailable' using errcode = '42501'; end if;

  update public.notifications n set read_at = greatest(n.created_at, clock_timestamp())
  where n.id = phase2_mark_notice.notice_id and n.recipient_user_id = actor and n.read_at is null;

  if not found and not exists (
    select 1 from public.notifications n where n.id = phase2_mark_notice.notice_id and n.recipient_user_id = actor
  ) then raise exception 'Notification is unavailable' using errcode = '42501'; end if;
end;
$$;

create function public.phase2_doctor_dashboard()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_dashboard('doctor'); $$;

create function public.phase2_therapy_dashboard()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_dashboard('therapist'); $$;

create function public.phase2_doctor_schedule()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_dashboard_schedule('doctor'); $$;

create function public.phase2_therapy_schedule()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_dashboard_schedule('therapist'); $$;

create function public.phase2_doctor_patients()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_doctor_patients(); $$;

create function public.phase2_programmes(role_name text, programme_id uuid default null, status_name text default null)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_programmes(role_name, programme_id, status_name); $$;

create function public.phase2_therapy_updates()
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_therapy_updates(); $$;

create function public.phase2_earnings(role_name text)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_earnings(role_name); $$;

create function public.phase2_doctor_visit(appointment_id uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_doctor_visit(appointment_id); $$;

create function public.phase2_therapy_visit(session_id uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$ select private.phase2_therapy_visit(session_id); $$;

create function public.phase2_mark_notice(notice_id uuid)
returns void language sql volatile security invoker set search_path = ''
as $$ select private.phase2_mark_notice(notice_id); $$;

revoke all on function private.phase2_dashboard_actor(text), private.phase2_dashboard_participant(text)
from public, anon, authenticated, service_role;

revoke all on function private.phase2_dashboard(text), private.phase2_dashboard_schedule(text),
  private.phase2_doctor_patients(), private.phase2_programmes(text, uuid, text), private.phase2_therapy_updates(),
  private.phase2_earnings(text), private.phase2_doctor_visit(uuid), private.phase2_therapy_visit(uuid), private.phase2_mark_notice(uuid),
  public.phase2_doctor_dashboard(), public.phase2_therapy_dashboard(), public.phase2_doctor_schedule(),
  public.phase2_therapy_schedule(), public.phase2_doctor_patients(), public.phase2_programmes(text, uuid, text),
  public.phase2_therapy_updates(), public.phase2_earnings(text), public.phase2_doctor_visit(uuid),
  public.phase2_therapy_visit(uuid), public.phase2_mark_notice(uuid)
from public, anon, authenticated, service_role;

grant execute on function private.phase2_dashboard(text), private.phase2_dashboard_schedule(text),
  private.phase2_doctor_patients(), private.phase2_programmes(text, uuid, text), private.phase2_therapy_updates(),
  private.phase2_earnings(text), private.phase2_doctor_visit(uuid), private.phase2_therapy_visit(uuid), private.phase2_mark_notice(uuid),
  public.phase2_doctor_dashboard(), public.phase2_therapy_dashboard(), public.phase2_doctor_schedule(),
  public.phase2_therapy_schedule(), public.phase2_doctor_patients(), public.phase2_programmes(text, uuid, text),
  public.phase2_therapy_updates(), public.phase2_earnings(text), public.phase2_doctor_visit(uuid),
  public.phase2_therapy_visit(uuid), public.phase2_mark_notice(uuid)
to authenticated;
