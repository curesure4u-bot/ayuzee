create schema private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated, service_role;

-- Future migrations must opt individual client roles into each resource.
alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated, service_role;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete restrict,
  display_name text not null check (length(btrim(display_name)) between 1 and 120),
  phone text,
  avatar_reference text,
  account_status text not null default 'active' check (account_status in ('active','suspended','closed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table private.account_roles (
  user_id uuid not null references public.profiles(id) on delete restrict,
  role text not null check (role in (
    'patient','doctor','therapist','student','provider','venue_owner','manufacturer',
    'admin','super_admin','product_admin','blog_admin','content_admin','orders_admin',
    'accounts_admin','doctor_admin','ayush_admin','support_admin'
  )),
  assigned_at timestamptz not null default now(),
  revoked_at timestamptz check (revoked_at >= assigned_at),
  primary key (user_id, role)
);

create table public.patient_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete restrict,
  patient_reference uuid not null unique default gen_random_uuid(),
  full_name text not null check (length(btrim(full_name)) between 1 and 160),
  date_of_birth date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create function private.set_updated_at() returns trigger
language plpgsql set search_path = ''
as $$
begin
  new.updated_at := statement_timestamp();
  return new;
end;
$$;
revoke all on function private.set_updated_at() from public, anon, authenticated;

create trigger profiles_updated before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger patient_profiles_updated before update on public.patient_profiles
  for each row execute function private.set_updated_at();

create function private.live_account_id() returns uuid
language sql stable security definer set search_path = ''
as $$
  select u.id
  from auth.users u
  join auth.sessions s on s.user_id = u.id
    and s.id = case when pg_input_is_valid(auth.jwt() ->> 'session_id', 'uuid')
      then (auth.jwt() ->> 'session_id')::uuid end
  join public.profiles p on p.id = u.id and p.account_status = 'active'
  where u.id = (select auth.uid()) and u.email_confirmed_at is not null
    and u.deleted_at is null and not u.is_anonymous
    and (u.banned_until is null or u.banned_until <= now())
    and (s.not_after is null or s.not_after > now());
$$;
revoke all on function private.live_account_id() from public, anon, authenticated;
grant execute on function private.live_account_id() to authenticated;

create function private.has_role(required_role text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from private.account_roles r
    where r.user_id = (select private.live_account_id()) and r.role = required_role
      and r.revoked_at is null
  );
$$;
revoke all on function private.has_role(text) from public, anon, authenticated;
grant execute on function private.has_role(text) to authenticated;

create function private.current_account_roles() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'user_id', (select auth.uid()),
    'roles', coalesce((
      select jsonb_agg(r.role order by r.role)
      from private.account_roles r
      where r.user_id = (select private.live_account_id()) and r.revoked_at is null
    ), '[]'::jsonb)
  );
$$;
revoke all on function private.current_account_roles() from public, anon, authenticated;
grant execute on function private.current_account_roles() to authenticated;

-- Keep the existing PostgREST contract. The definer lookup lives outside the API schema.
create function public.account_effective_roles() returns jsonb
language sql stable security invoker set search_path = ''
as $$ select private.current_account_roles(); $$;
revoke all on function public.account_effective_roles() from public, anon, authenticated;
grant execute on function public.account_effective_roles() to authenticated;

alter table public.profiles enable row level security;
alter table public.patient_profiles enable row level security;
alter table private.account_roles enable row level security;

revoke all on table public.profiles, public.patient_profiles, private.account_roles from public, anon, authenticated;
grant select on public.profiles, public.patient_profiles to authenticated;
grant select, insert, update on public.profiles, public.patient_profiles, private.account_roles to service_role;

create policy read_own_profile on public.profiles for select to authenticated
  using (id = (select private.live_account_id()));
create policy read_own_patient_profile on public.patient_profiles for select to authenticated
  using (user_id = (select auth.uid()) and (select private.has_role('patient')));

-- Practitioner, clinic, and service catalogue.
create table public.doctor_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references public.profiles(id) on delete set null,
  full_name text not null check (btrim(full_name) <> ''),
  professional_title text,
  biography text,
  medical_discipline text,
  profile_image_reference text,
  experience_start_date date,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected', 'revoked')),
  publication_status text not null default 'draft'
    check (publication_status in ('draft', 'published', 'archived')),
  account_status text not null default 'active'
    check (account_status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table private.doctor_registrations (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctor_profiles(id) on delete cascade,
  registration_authority text not null check (btrim(registration_authority) <> ''),
  registration_number text not null check (btrim(registration_number) <> ''),
  jurisdiction text,
  expires_on date,
  evidence_object_key text,
  verified_at timestamptz,
  verified_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (doctor_id, registration_authority, registration_number)
);

create table public.doctor_qualifications (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctor_profiles(id) on delete cascade,
  qualification text not null check (btrim(qualification) <> ''),
  institution text,
  completion_year smallint check (completion_year between 1 and 9999),
  qualification_type text,
  verification_status text not null default 'pending'
    check (verification_status in ('pending', 'verified', 'rejected', 'revoked'))
);

create table public.specialisations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  description text,
  status text not null default 'inactive' check (status in ('active', 'inactive'))
);
create unique index specialisations_name_key on public.specialisations (lower(btrim(name)));

create table public.doctor_specialisations (
  doctor_id uuid not null references public.doctor_profiles(id) on delete cascade,
  specialisation_id uuid not null references public.specialisations(id),
  is_primary boolean not null default false,
  primary key (doctor_id, specialisation_id)
);
create unique index doctor_specialisations_primary_key on public.doctor_specialisations (doctor_id)
  where is_primary;
create index doctor_specialisations_search_idx on public.doctor_specialisations (specialisation_id, doctor_id);

create table public.doctor_languages (
  doctor_id uuid not null references public.doctor_profiles(id) on delete cascade,
  language_code text not null check (language_code ~ '^[a-z]{2,3}(-[a-z0-9]{2,8})*$'),
  primary key (doctor_id, language_code)
);
create index doctor_languages_search_idx on public.doctor_languages (language_code, doctor_id);
create index doctor_qualifications_doctor_idx on public.doctor_qualifications (doctor_id);
create index doctor_registrations_verified_by_idx on private.doctor_registrations (verified_by);

create table public.clinics (
  id uuid primary key default gen_random_uuid(),
  clinic_name text not null check (btrim(clinic_name) <> ''),
  address_line_1 text,
  address_line_2 text,
  city text not null check (btrim(city) <> ''),
  state text,
  postal_code text,
  country_code text not null default 'IN' check (country_code ~ '^[A-Z]{2}$'),
  latitude numeric(9,6) check (latitude between -90 and 90),
  longitude numeric(9,6) check (longitude between -180 and 180),
  timezone text not null default 'Asia/Kolkata',
  public_phone text,
  public_email text,
  status text not null default 'inactive' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((latitude is null) = (longitude is null)),
  check (
    (timezone = 'UTC' or timezone ~ '^[A-Za-z_]+(/[A-Za-z0-9_+\-]+)+$')
    and pg_catalog.timezone(timezone, timestamp '2000-01-01 00:00:00') is not null
  )
);
create index clinics_city_search_idx on public.clinics (lower(city)) where status = 'active';

create table public.doctor_clinics (
  doctor_id uuid not null references public.doctor_profiles(id),
  clinic_id uuid not null references public.clinics(id),
  status text not null default 'inactive' check (status in ('active', 'inactive')),
  primary key (doctor_id, clinic_id)
);
create index doctor_clinics_clinic_idx on public.doctor_clinics (clinic_id, doctor_id);

create table public.therapy_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null check (btrim(name) <> ''),
  description text,
  status text not null default 'inactive' check (status in ('active', 'inactive'))
);
create unique index therapy_categories_name_key on public.therapy_categories (lower(btrim(name)));

create table public.therapies (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.therapy_categories(id),
  name text not null check (btrim(name) <> ''),
  description text,
  procedure_information text,
  preparation_information text,
  precautions text,
  contraindications text,
  image_reference text,
  clinical_review_status text not null default 'pending'
    check (clinical_review_status in ('pending', 'approved', 'rejected', 'revoked')),
  publication_status text not null default 'draft'
    check (publication_status in ('draft', 'published', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index therapies_category_name_key on public.therapies (category_id, lower(btrim(name)));

create table public.services (
  id uuid primary key default gen_random_uuid(),
  service_name text not null check (btrim(service_name) <> ''),
  service_type text not null check (service_type in ('consultation', 'therapy')),
  therapy_id uuid references public.therapies(id),
  description text,
  status text not null default 'inactive' check (status in ('active', 'inactive')),
  check ((service_type = 'therapy') = (therapy_id is not null))
);
create index services_therapy_idx on public.services (therapy_id) where therapy_id is not null;

create table public.doctor_services (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null,
  clinic_id uuid not null,
  service_id uuid not null references public.services(id),
  duration_minutes integer not null check (duration_minutes > 0),
  fee_minor_units bigint not null check (fee_minor_units >= 0),
  currency text not null default 'INR' check (currency ~ '^[A-Z]{3}$'),
  consultation_mode text not null check (consultation_mode in ('in_person', 'online')),
  is_bookable boolean not null default false,
  status text not null default 'inactive' check (status in ('active', 'inactive')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, doctor_id, clinic_id),
  foreign key (doctor_id, clinic_id) references public.doctor_clinics(doctor_id, clinic_id),
  check (not is_bookable or status = 'active')
);
create unique index doctor_services_active_key
  on public.doctor_services (doctor_id, clinic_id, service_id, consultation_mode)
  where status = 'active';
create index doctor_services_clinic_assignment_idx on public.doctor_services (doctor_id, clinic_id);
create index doctor_services_service_idx on public.doctor_services (service_id, doctor_id);

-- The account-to-practitioner link is unavailable to API readers. Other RLS
-- policies can ask only whether the current account is this active provider.
create function private.is_linked_doctor(p_doctor_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and (select private.has_role('doctor'))
    and exists (
      select 1
      from public.doctor_profiles as doctor
      where doctor.id = p_doctor_id
        and doctor.user_id = (select auth.uid())
        and doctor.account_status = 'active'
        and doctor.verification_status = 'verified'
    );
$$;
revoke all on function private.is_linked_doctor(uuid) from public, anon, authenticated;
grant execute on function private.is_linked_doctor(uuid) to authenticated;

revoke all on table public.doctor_profiles, public.doctor_qualifications, public.specialisations,
  public.doctor_specialisations, public.doctor_languages, public.clinics, public.doctor_clinics,
  public.therapy_categories, public.therapies, public.services, public.doctor_services
  from public, anon, authenticated;
revoke all on table private.doctor_registrations from public, anon, authenticated;

grant select (id, full_name, professional_title, biography, medical_discipline,
  profile_image_reference, experience_start_date)
  on public.doctor_profiles to anon, authenticated;
grant select (id, doctor_id, qualification, institution, completion_year, qualification_type)
  on public.doctor_qualifications to anon, authenticated;
grant select (id, name, description) on public.specialisations to anon, authenticated;
grant select on table public.doctor_specialisations, public.doctor_languages to anon, authenticated;
grant select (id, clinic_name, address_line_1, address_line_2, city, state, postal_code,
  country_code, latitude, longitude, timezone, public_phone, public_email)
  on public.clinics to anon, authenticated;
grant select (doctor_id, clinic_id) on public.doctor_clinics to anon, authenticated;
grant select (id, name, description) on public.therapy_categories to anon, authenticated;
grant select (id, category_id, name, description, procedure_information, preparation_information,
  precautions, contraindications, image_reference)
  on public.therapies to anon, authenticated;
grant select (id, service_name, service_type, therapy_id, description) on public.services to anon, authenticated;
grant select (id, doctor_id, clinic_id, service_id, duration_minutes, fee_minor_units, currency,
  consultation_mode, is_bookable)
  on public.doctor_services to anon, authenticated;
grant select, insert, update, delete on table public.doctor_profiles, public.doctor_qualifications,
  public.specialisations, public.doctor_specialisations, public.doctor_languages, public.clinics,
  public.doctor_clinics, public.therapy_categories, public.therapies, public.services,
  public.doctor_services, private.doctor_registrations to service_role;

alter table public.doctor_profiles enable row level security;
alter table public.doctor_qualifications enable row level security;
alter table public.specialisations enable row level security;
alter table public.doctor_specialisations enable row level security;
alter table public.doctor_languages enable row level security;
alter table public.clinics enable row level security;
alter table public.doctor_clinics enable row level security;
alter table public.therapy_categories enable row level security;
alter table public.therapies enable row level security;
alter table public.services enable row level security;
alter table public.doctor_services enable row level security;
alter table private.doctor_registrations enable row level security;

create policy doctor_profiles_directory_read on public.doctor_profiles for select to anon, authenticated
  using (verification_status = 'verified' and publication_status = 'published' and account_status = 'active');
create policy doctor_qualifications_directory_read on public.doctor_qualifications for select to anon, authenticated
  using (
    verification_status = 'verified'
    and exists (select 1 from public.doctor_profiles as doctor where doctor.id = doctor_id)
  );
create policy specialisations_directory_read on public.specialisations for select to anon, authenticated
  using (status = 'active');
create policy doctor_specialisations_directory_read on public.doctor_specialisations for select to anon, authenticated
  using (
    exists (select 1 from public.doctor_profiles as doctor where doctor.id = doctor_id)
    and exists (select 1 from public.specialisations as specialty where specialty.id = specialisation_id)
  );
create policy doctor_languages_directory_read on public.doctor_languages for select to anon, authenticated
  using (exists (select 1 from public.doctor_profiles as doctor where doctor.id = doctor_id));
create policy clinics_directory_read on public.clinics for select to anon, authenticated
  using (status = 'active');
create policy doctor_clinics_directory_read on public.doctor_clinics for select to anon, authenticated
  using (
    status = 'active'
    and exists (select 1 from public.doctor_profiles as doctor where doctor.id = doctor_id)
    and exists (select 1 from public.clinics as clinic where clinic.id = clinic_id)
  );
create policy therapy_categories_directory_read on public.therapy_categories for select to anon, authenticated
  using (status = 'active');
create policy therapies_directory_read on public.therapies for select to anon, authenticated
  using (
    clinical_review_status = 'approved'
    and publication_status = 'published'
    and exists (select 1 from public.therapy_categories as category where category.id = category_id)
  );
create policy services_directory_read on public.services for select to anon, authenticated
  using (
    status = 'active'
    and (therapy_id is null or exists (select 1 from public.therapies as therapy where therapy.id = therapy_id))
  );
create policy doctor_services_directory_read on public.doctor_services for select to anon, authenticated
  using (
    status = 'active'
    and exists (
      select 1 from public.doctor_clinics as assignment
      where assignment.doctor_id = doctor_services.doctor_id
        and assignment.clinic_id = doctor_services.clinic_id
    )
    and exists (select 1 from public.services as service where service.id = service_id)
  );

create extension if not exists btree_gist with schema extensions;
set local search_path = public, extensions;

create table private.doctor_availability_rules (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null,
  clinic_id uuid not null,
  weekday smallint not null check (weekday between 1 and 7), -- ISO Monday = 1
  starts_local time not null,
  ends_local time not null check (ends_local > starts_local),
  effective_from date not null,
  effective_until date check (effective_until >= effective_from),
  is_active boolean not null default true,
  foreign key (doctor_id, clinic_id) references public.doctor_clinics(doctor_id, clinic_id)
);
create index doctor_availability_rules_location_idx
  on private.doctor_availability_rules (doctor_id, clinic_id, weekday, effective_from);

create table private.doctor_availability_exceptions (
  id uuid primary key default gen_random_uuid(),
  doctor_id uuid not null references public.doctor_profiles(id),
  clinic_id uuid,
  start_at timestamptz not null check (isfinite(start_at)),
  end_at timestamptz not null check (isfinite(end_at) and end_at > start_at),
  exception_type text not null check (exception_type in ('unavailable','extra_availability')),
  reason text,
  foreign key (doctor_id, clinic_id) references public.doctor_clinics(doctor_id, clinic_id),
  check (clinic_id is not null or exception_type = 'unavailable')
);
create index doctor_availability_exceptions_location_idx
  on private.doctor_availability_exceptions (doctor_id, clinic_id, start_at);

-- A pending appointment is the hold. One row keeps the same ID after confirmation.
create table public.appointments (
  id uuid primary key default gen_random_uuid(),
  appointment_reference uuid not null unique default gen_random_uuid(),
  patient_id uuid not null references public.patient_profiles(id),
  doctor_id uuid not null references public.doctor_profiles(id),
  clinic_id uuid not null references public.clinics(id),
  service_offering_id uuid not null,
  scheduled_start_at timestamptz not null check (isfinite(scheduled_start_at)),
  scheduled_end_at timestamptz not null check (isfinite(scheduled_end_at) and scheduled_end_at > scheduled_start_at),
  status text not null default 'held' check (status in (
    'held','payment_pending','confirmed','in_progress','completed','cancelled','expired','no_show'
  )),
  hold_expires_at timestamptz not null check (isfinite(hold_expires_at) and hold_expires_at <= scheduled_start_at),
  idempotency_key uuid not null,
  booking_origin text not null check (booking_origin in ('doctor','therapy','staff')),
  agreed_fee_minor_units bigint not null check (agreed_fee_minor_units >= 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  service_snapshot text not null check (length(btrim(service_snapshot)) > 0),
  practitioner_snapshot text not null check (length(btrim(practitioner_snapshot)) > 0),
  clinic_snapshot text not null check (length(btrim(clinic_snapshot)) > 0),
  confirmed_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (service_offering_id, doctor_id, clinic_id)
    references public.doctor_services(id, doctor_id, clinic_id),
  unique (patient_id, idempotency_key),
  unique (id, patient_id, doctor_id),
  unique (id, agreed_fee_minor_units, currency),
  check (status not in ('confirmed','in_progress','completed','no_show') or confirmed_at is not null),
  check ((status = 'completed') = (completed_at is not null)),
  check ((status = 'cancelled') = (cancelled_at is not null)),
  check (confirmed_at is null or confirmed_at < hold_expires_at),
  check (completed_at is null or completed_at >= confirmed_at),
  exclude using gist (doctor_id with =, tstzrange(scheduled_start_at, scheduled_end_at, '[)') with &&)
    where (status in ('held','payment_pending','confirmed','in_progress','completed','no_show')),
  exclude using gist (patient_id with =, tstzrange(scheduled_start_at, scheduled_end_at, '[)') with &&)
    where (status in ('held','payment_pending','confirmed','in_progress','completed','no_show'))
);
create index appointments_patient_schedule_idx on public.appointments (patient_id, scheduled_start_at);
create index appointments_doctor_schedule_idx on public.appointments (doctor_id, scheduled_start_at);
create index appointments_clinic_idx on public.appointments (clinic_id);
create index appointments_offering_idx on public.appointments (service_offering_id, doctor_id, clinic_id);
create index appointments_expiring_holds_idx on public.appointments (hold_expires_at)
  where status in ('held','payment_pending');

create table public.appointment_intake (
  appointment_id uuid primary key references public.appointments(id),
  consultation_reason text not null check (length(btrim(consultation_reason)) between 1 and 4000),
  symptoms text check (length(symptoms) <= 8000),
  medical_history text check (length(medical_history) <= 8000),
  allergies text check (length(allergies) <= 4000),
  current_medications text check (length(current_medications) <= 4000),
  patient_notes text check (length(patient_notes) <= 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.appointment_status_history (
  id bigint generated always as identity primary key,
  appointment_id uuid not null references public.appointments(id),
  previous_status text,
  new_status text not null,
  created_at timestamptz not null default clock_timestamp()
);
create index appointment_status_history_appointment_idx
  on public.appointment_status_history (appointment_id, id);

create function private.enforce_appointment_status() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'held' or new.hold_expires_at <= clock_timestamp()
       or new.confirmed_at is not null then
      raise exception 'New appointments must start with a live hold' using errcode = '23514';
    end if;
    return new;
  end if;

  if (to_jsonb(new) - array['status','confirmed_at','completed_at','cancelled_at','updated_at'])
     is distinct from
     (to_jsonb(old) - array['status','confirmed_at','completed_at','cancelled_at','updated_at']) then
    raise exception 'Appointment booking details are immutable' using errcode = '23514';
  end if;
  if (new.confirmed_at, new.completed_at, new.cancelled_at) is distinct from
     (old.confirmed_at, old.completed_at, old.cancelled_at) then
    raise exception 'Appointment status timestamps are set by the database' using errcode = '23514';
  end if;
  if new.status = old.status then
    return new;
  end if;
  if not (
    (old.status in ('held','payment_pending') and new.status in ('expired','confirmed','cancelled'))
    or (old.status = 'held' and new.status = 'payment_pending')
    or (old.status = 'confirmed' and new.status in ('in_progress','cancelled','no_show'))
    or (old.status = 'in_progress' and new.status = 'completed')
  ) then
    raise exception 'Invalid appointment status change' using errcode = '23514';
  end if;
  if new.status in ('payment_pending','confirmed') and clock_timestamp() >= old.hold_expires_at then
    raise exception 'Appointment hold has expired' using errcode = '23514';
  end if;
  if new.status = 'expired' and clock_timestamp() < old.hold_expires_at then
    raise exception 'Appointment hold is still active' using errcode = '23514';
  end if;
  if new.status = 'confirmed' then new.confirmed_at := clock_timestamp(); end if;
  if new.status = 'completed' then new.completed_at := clock_timestamp(); end if;
  if new.status = 'cancelled' then new.cancelled_at := clock_timestamp(); end if;
  return new;
end;
$$;
revoke all on function private.enforce_appointment_status() from public, anon, authenticated;

create function private.record_appointment_status() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.appointment_status_history (appointment_id, new_status)
      values (new.id, new.status);
  elsif new.status is distinct from old.status then
    insert into public.appointment_status_history (appointment_id, previous_status, new_status)
      values (new.id, old.status, new.status);
  end if;
  return null;
end;
$$;
revoke all on function private.record_appointment_status() from public, anon, authenticated;

create trigger appointments_enforce_status before insert or update on public.appointments
  for each row execute function private.enforce_appointment_status();
create trigger appointments_updated before update on public.appointments
  for each row execute function private.set_updated_at();
create trigger appointments_record_status after insert or update of status on public.appointments
  for each row execute function private.record_appointment_status();
create trigger appointment_intake_updated before update on public.appointment_intake
  for each row execute function private.set_updated_at();

alter table private.doctor_availability_rules enable row level security;
alter table private.doctor_availability_exceptions enable row level security;
alter table public.appointments enable row level security;
alter table public.appointment_intake enable row level security;
alter table public.appointment_status_history enable row level security;

revoke all on table public.appointments, public.appointment_intake, public.appointment_status_history,
  private.doctor_availability_rules, private.doctor_availability_exceptions from public, anon, authenticated;
grant select on public.appointments, public.appointment_intake, public.appointment_status_history to authenticated;
grant select, insert, update on public.appointments, public.appointment_intake,
  private.doctor_availability_rules, private.doctor_availability_exceptions to service_role;
grant select on public.appointment_status_history to service_role;

create policy read_own_or_assigned_appointment on public.appointments for select to authenticated
  using (
    exists (select 1 from public.patient_profiles p where p.id = appointments.patient_id and p.user_id = (select auth.uid()))
    or (appointments.confirmed_at is not null and private.is_linked_doctor(appointments.doctor_id))
  );
create policy read_matching_appointment_intake on public.appointment_intake for select to authenticated
  using (exists (select 1 from public.appointments a where a.id = appointment_intake.appointment_id));
create policy read_matching_appointment_status on public.appointment_status_history for select to authenticated
  using (exists (select 1 from public.appointments a where a.id = appointment_status_history.appointment_id));

-- Clinical records, payments and verified reviews. No browser write grants.
create function private.is_linked_patient(target_patient_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select (select private.has_role('patient')) and exists (
    select 1 from public.patient_profiles patient
    where patient.id = target_patient_id and patient.user_id = (select auth.uid())
  )
$$;

create function private.owns_care_appointment(target_appointment_id uuid, as_practitioner boolean)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.appointments appointment
    where appointment.id = target_appointment_id
      and case when as_practitioner then appointment.confirmed_at is not null and private.is_linked_doctor(appointment.doctor_id)
               else private.is_linked_patient(appointment.patient_id) end
  )
$$;

create table public.clinical_encounters (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique,
  patient_id uuid not null,
  practitioner_id uuid not null,
  encounter_status text not null default 'planned'
    check (encounter_status in ('planned', 'in_progress', 'completed', 'cancelled')),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (appointment_id, patient_id, practitioner_id)
    references public.appointments (id, patient_id, doctor_id) on delete restrict,
  unique (id, practitioner_id),
  unique (id, patient_id, practitioner_id),
  check (completed_at is null or (started_at is not null and completed_at >= started_at)),
  check ((encounter_status = 'completed') = (completed_at is not null)),
  check (encounter_status <> 'in_progress' or started_at is not null)
);

create table public.treatment_records (
  id uuid primary key default gen_random_uuid(),
  encounter_id uuid not null,
  author_practitioner_id uuid not null,
  patient_visible_summary text,
  follow_up_instructions text,
  release_status text not null default 'draft'
    check (release_status in ('draft', 'released', 'withdrawn')),
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (encounter_id, author_practitioner_id)
    references public.clinical_encounters (id, practitioner_id) on delete restrict,
  check ((release_status = 'draft') = (released_at is null)),
  check (release_status <> 'released' or nullif(btrim(patient_visible_summary), '') is not null)
);

-- Raw treatment detail and internal notes never share a patient-readable row.
create table private.treatment_record_notes (
  treatment_record_id uuid primary key references public.treatment_records (id) on delete restrict,
  treatment_description text not null check (btrim(treatment_description) <> ''),
  internal_notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index treatment_records_encounter_idx on public.treatment_records (encounter_id);

create table public.prescriptions (
  id uuid primary key default gen_random_uuid(),
  prescription_reference text not null unique check (btrim(prescription_reference) <> ''),
  encounter_id uuid not null,
  prescribing_practitioner_id uuid not null,
  issued_at timestamptz,
  publication_status text not null default 'draft'
    check (publication_status in ('draft', 'published', 'withdrawn')),
  version integer not null default 1 check (version >= 1),
  supersedes_prescription_id uuid unique,
  prior_version integer generated always as (version - 1) stored,
  general_instructions text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (encounter_id, prescribing_practitioner_id)
    references public.clinical_encounters (id, practitioner_id) on delete restrict,
  unique (id, encounter_id, prescribing_practitioner_id, version),
  foreign key (supersedes_prescription_id, encounter_id, prescribing_practitioner_id, prior_version)
    references public.prescriptions (id, encounter_id, prescribing_practitioner_id, version) on delete restrict,
  check ((version = 1) = (supersedes_prescription_id is null)),
  check ((publication_status = 'draft') = (issued_at is null))
);

create index prescriptions_encounter_idx on public.prescriptions (encounter_id);

create table public.prescription_items (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references public.prescriptions (id) on delete restrict,
  medicine_name text not null check (btrim(medicine_name) <> ''),
  strength text,
  dosage text not null check (btrim(dosage) <> ''),
  frequency text not null check (btrim(frequency) <> ''),
  administration_route text,
  duration text,
  special_instructions text
);

create index prescription_items_prescription_idx on public.prescription_items (prescription_id);

create table public.medical_documents (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient_profiles (id) on delete restrict,
  appointment_id uuid,
  encounter_id uuid,
  practitioner_id uuid,
  document_type text not null check (btrim(document_type) <> ''),
  storage_reference uuid not null unique,
  uploaded_by uuid not null references public.profiles (id) on delete restrict,
  visibility_status text not null default 'private'
    check (visibility_status in ('private', 'released', 'withdrawn')),
  created_at timestamptz not null default now(),
  foreign key (appointment_id, patient_id, practitioner_id)
    references public.appointments (id, patient_id, doctor_id) on delete restrict,
  foreign key (encounter_id, patient_id, practitioner_id)
    references public.clinical_encounters (id, patient_id, practitioner_id) on delete restrict,
  check (num_nonnulls(appointment_id, encounter_id) <= 1),
  check ((practitioner_id is not null) = (num_nonnulls(appointment_id, encounter_id) = 1))
);

comment on column public.medical_documents.storage_reference is
  'Opaque object UUID in protected clinical storage. Server reauthorizes each short-lived retrieval. No public URLs.';
create index medical_documents_patient_idx on public.medical_documents (patient_id, created_at desc);
create index medical_documents_appointment_idx on public.medical_documents (appointment_id) where appointment_id is not null;
create index medical_documents_encounter_idx on public.medical_documents (encounter_id) where encounter_id is not null;
create index clinical_encounters_patient_idx on public.clinical_encounters (patient_id, created_at desc);
create index clinical_encounters_practitioner_idx on public.clinical_encounters (practitioner_id, created_at desc);

create function private.can_read_prescription(target_prescription_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.prescriptions prescription
    join public.clinical_encounters encounter on encounter.id = prescription.encounter_id
    where prescription.id = target_prescription_id
      and (private.is_linked_doctor(encounter.practitioner_id)
        or (prescription.publication_status = 'published' and private.is_linked_patient(encounter.patient_id)))
  )
$$;

create function private.is_treatment_practitioner(target_treatment_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.treatment_records treatment
    where treatment.id = target_treatment_id and private.is_linked_doctor(treatment.author_practitioner_id)
  )
$$;

create function private.is_released_encounter_patient(target_encounter_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.clinical_encounters encounter
    where encounter.id = target_encounter_id and private.is_linked_patient(encounter.patient_id)
      and (
        exists (select 1 from public.treatment_records t where t.encounter_id = encounter.id and t.release_status = 'released')
        or exists (select 1 from public.prescriptions p where p.encounter_id = encounter.id and p.publication_status = 'published')
        or exists (select 1 from public.medical_documents d where d.encounter_id = encounter.id and d.visibility_status = 'released')
      )
  )
$$;

create trigger stamp_clinical_encounter before update on public.clinical_encounters
  for each row execute function private.set_updated_at();
create trigger stamp_treatment_record before update on public.treatment_records
  for each row execute function private.set_updated_at();
create trigger stamp_treatment_notes before update on private.treatment_record_notes
  for each row execute function private.set_updated_at();
create trigger stamp_prescription before update on public.prescriptions
  for each row execute function private.set_updated_at();

create function private.check_prescription_publication()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    if new.publication_status <> 'draft' then
      raise exception 'Create a prescription draft before publication' using errcode = '23514';
    end if;
    return new;
  end if;

  if (old.id, old.encounter_id, old.prescribing_practitioner_id, old.version, old.supersedes_prescription_id)
     is distinct from
     (new.id, new.encounter_id, new.prescribing_practitioner_id, new.version, new.supersedes_prescription_id) then
    raise exception 'Prescription identity and version cannot change' using errcode = '23514';
  end if;

  if old.publication_status <> 'draft' and (
    (old.prescription_reference, old.issued_at, old.general_instructions, old.created_at) is distinct from
    (new.prescription_reference, new.issued_at, new.general_instructions, new.created_at)
    or new.publication_status = 'draft'
    or (old.publication_status = 'withdrawn' and new.publication_status <> 'withdrawn')
  ) then
    raise exception 'Issued prescription content is immutable' using errcode = '23514';
  end if;

  if old.publication_status = 'draft' and new.publication_status <> 'draft'
    and (new.publication_status <> 'published'
      or not exists (select 1 from public.prescription_items item where item.prescription_id = new.id))
  then
    raise exception 'Publication requires a draft with prescription items' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger check_prescription_publication before insert or update on public.prescriptions
  for each row execute function private.check_prescription_publication();

create function private.check_prescription_item_draft()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  target_id uuid;
begin
  if tg_op = 'DELETE' then
    target_id := old.prescription_id;
  else
    target_id := new.prescription_id;
    if tg_op = 'UPDATE' and target_id is distinct from old.prescription_id then
      raise exception 'Prescription item cannot move between prescriptions' using errcode = '23514';
    end if;
  end if;

  -- Write the parent row to serialize item edits against publication, including under snapshot isolation.
  update public.prescriptions set updated_at = statement_timestamp()
    where id = target_id and publication_status = 'draft';
  if not found then
    raise exception 'Prescription items can only change in a draft' using errcode = '23514';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create trigger check_prescription_item_draft before insert or update or delete on public.prescription_items
  for each row execute function private.check_prescription_item_draft();

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null,
  payment_provider text not null check (payment_provider ~ '^[a-z][a-z0-9_-]{1,31}$'),
  provider_order_id text check (btrim(provider_order_id) <> ''),
  provider_payment_id text check (btrim(provider_payment_id) <> ''),
  idempotency_key uuid not null default gen_random_uuid(),
  amount_minor_units bigint not null check (amount_minor_units > 0),
  currency text not null check (currency ~ '^[A-Z]{3}$'),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'authorized', 'failed', 'cancelled', 'verified')),
  verified_at timestamptz,
  refund_reserved_minor_units bigint not null default 0,
  refunded_minor_units bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (appointment_id, amount_minor_units, currency)
    references public.appointments (id, agreed_fee_minor_units, currency) on delete restrict,
  unique (appointment_id, idempotency_key),
  unique (id, payment_provider),
  unique (payment_provider, provider_order_id),
  unique (payment_provider, provider_payment_id),
  check ((payment_status = 'verified') = (verified_at is not null)),
  check (verified_at is null or provider_payment_id is not null),
  check (refunded_minor_units >= 0 and refund_reserved_minor_units between refunded_minor_units and amount_minor_units)
);

-- An appointment can be retried, but settled only once even after refund.
create unique index payments_one_verified_per_appointment
  on public.payments (appointment_id) where verified_at is not null;

create function private.preserve_payment_identity()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if (old.id, old.appointment_id, old.payment_provider, old.idempotency_key, old.amount_minor_units, old.currency)
      is distinct from
     (new.id, new.appointment_id, new.payment_provider, new.idempotency_key, new.amount_minor_units, new.currency)
    or (old.provider_order_id is not null and old.provider_order_id is distinct from new.provider_order_id)
    or (old.provider_payment_id is not null and old.provider_payment_id is distinct from new.provider_payment_id)
    or (old.verified_at is not null and old.verified_at is distinct from new.verified_at)
  then
    raise exception 'Payment identity and verification are immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger preserve_payment_identity before update on public.payments
  for each row execute function private.preserve_payment_identity();
create trigger stamp_payment before update on public.payments
  for each row execute function private.set_updated_at();

create table public.payment_events (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null,
  payment_provider text not null,
  provider_event_id text not null check (btrim(provider_event_id) <> ''),
  event_type text not null check (btrim(event_type) <> ''),
  processing_status text not null default 'received'
    check (processing_status in ('received', 'processed', 'ignored', 'failed')),
  received_at timestamptz not null default now(),
  processed_at timestamptz,
  foreign key (payment_id, payment_provider) references public.payments (id, payment_provider) on delete restrict,
  unique (payment_provider, provider_event_id),
  check ((processing_status = 'received') = (processed_at is null)),
  check (processed_at is null or processed_at >= received_at)
);

create index payment_events_payment_idx on public.payment_events (payment_id, received_at desc);

create table public.refunds (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null,
  payment_provider text not null,
  provider_refund_id text check (btrim(provider_refund_id) <> ''),
  idempotency_key uuid not null default gen_random_uuid(),
  refund_amount_minor_units bigint not null check (refund_amount_minor_units > 0),
  refund_reason text,
  refund_status text not null default 'pending'
    check (refund_status in ('pending', 'completed', 'failed', 'cancelled')),
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (payment_id, payment_provider) references public.payments (id, payment_provider) on delete restrict,
  unique (payment_provider, provider_refund_id),
  unique (payment_id, idempotency_key),
  check ((refund_status = 'completed') = (completed_at is not null)),
  check (refund_status <> 'completed' or provider_refund_id is not null),
  check (completed_at is null or completed_at >= created_at)
);

create function private.account_for_refund()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  reserved_delta bigint := 0;
  completed_delta bigint := 0;
begin
  if tg_op = 'DELETE' then
    raise exception 'Refund history cannot be deleted' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if (old.id, old.payment_id, old.payment_provider, old.idempotency_key, old.refund_amount_minor_units, old.created_at)
        is distinct from
       (new.id, new.payment_id, new.payment_provider, new.idempotency_key, new.refund_amount_minor_units, new.created_at)
      or (old.provider_refund_id is not null and old.provider_refund_id is distinct from new.provider_refund_id)
      or (old.refund_status <> 'pending' and
        (old.refund_status, old.completed_at) is distinct from (new.refund_status, new.completed_at))
    then
      raise exception 'Refund identity and final state are immutable' using errcode = '23514';
    end if;
    if old.refund_status in ('pending', 'completed') then reserved_delta := -old.refund_amount_minor_units; end if;
    if old.refund_status = 'completed' then completed_delta := -old.refund_amount_minor_units; end if;
  end if;

  if new.refund_status in ('pending', 'completed') then reserved_delta := reserved_delta + new.refund_amount_minor_units; end if;
  if new.refund_status = 'completed' then completed_delta := completed_delta + new.refund_amount_minor_units; end if;

  -- The compare and update share a locked row. Reserved pending refunds count against the cap.
  update public.payments payment
  set refund_reserved_minor_units = payment.refund_reserved_minor_units + reserved_delta,
      refunded_minor_units = payment.refunded_minor_units + completed_delta
  where payment.id = new.payment_id and payment.payment_provider = new.payment_provider
    and payment.verified_at is not null
    and payment.refund_reserved_minor_units::numeric + reserved_delta between 0 and payment.amount_minor_units;

  if not found then
    raise exception 'Refund requires a verified payment with sufficient unreserved balance' using errcode = '23514';
  end if;
  return new;
end;
$$;

-- AFTER handles only actual inserts/updates; an idempotent ON CONFLICT DO NOTHING cannot reserve twice.
create trigger account_for_refund after insert or update or delete on public.refunds
  for each row execute function private.account_for_refund();

create table public.receipts (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null unique references public.payments (id) on delete restrict,
  receipt_reference text not null unique check (btrim(receipt_reference) <> ''),
  receipt_storage_reference uuid not null unique,
  issued_at timestamptz not null default now()
);

comment on column public.receipts.receipt_storage_reference is
  'Opaque object UUID in protected receipt storage. Server reauthorizes each short-lived retrieval. No public URLs.';

create function private.require_verified_receipt_payment()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.payments payment
    where payment.id = new.payment_id and payment.verified_at is not null
  ) then
    raise exception 'Receipt requires a verified payment' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger require_verified_receipt_payment before insert or update of payment_id on public.receipts
  for each row execute function private.require_verified_receipt_payment();

create function private.owns_care_payment(target_payment_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.payments payment
    where payment.id = target_payment_id and private.owns_care_appointment(payment.appointment_id, false)
  )
$$;

create table public.doctor_reviews (
  id uuid primary key default gen_random_uuid(),
  appointment_id uuid not null unique,
  patient_id uuid not null,
  doctor_id uuid not null,
  rating smallint not null check (rating between 1 and 5),
  review_text text check (char_length(review_text) <= 4000),
  anonymity_preference boolean not null default true,
  moderation_status text not null default 'pending'
    check (moderation_status in ('pending', 'published', 'rejected', 'withdrawn')),
  moderated_by uuid references public.profiles (id) on delete restrict,
  moderated_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (appointment_id, patient_id, doctor_id)
    references public.appointments (id, patient_id, doctor_id) on delete restrict,
  check ((moderated_by is null) = (moderated_at is null)),
  check (moderation_status <> 'published' or (published_at is not null and moderated_at is not null)),
  check (published_at is null or (moderated_at is not null and published_at >= moderated_at))
);

create index doctor_reviews_patient_idx on public.doctor_reviews (patient_id, created_at desc);
create index doctor_reviews_published_doctor_idx on public.doctor_reviews (doctor_id) where moderation_status = 'published';
create trigger stamp_doctor_review before update on public.doctor_reviews
  for each row execute function private.set_updated_at();

create function private.verify_review_appointment()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  perform 1 from public.appointments appointment
  where appointment.id = new.appointment_id and appointment.patient_id = new.patient_id
    and appointment.doctor_id = new.doctor_id and appointment.status = 'completed'
  for share;
  if not found then
    raise exception 'Review requires the matching completed appointment' using errcode = '23514';
  end if;
  return new;
end;
$$;

create trigger verify_review_appointment before insert or update on public.doctor_reviews
  for each row execute function private.verify_review_appointment();

-- This projection contains no patient or review identifiers. A public projection is a separate release.
create view private.doctor_review_totals with (security_invoker = true) as
  select review.doctor_id, count(*) as published_review_count, avg(review.rating) as average_rating
  from public.doctor_reviews review join public.appointments appointment on appointment.id = review.appointment_id
  where review.moderation_status = 'published' and appointment.status = 'completed'
  group by review.doctor_id;

alter table public.clinical_encounters enable row level security;
alter table public.treatment_records enable row level security;
alter table private.treatment_record_notes enable row level security;
alter table public.prescriptions enable row level security;
alter table public.prescription_items enable row level security;
alter table public.medical_documents enable row level security;
alter table public.payments enable row level security;
alter table public.payment_events enable row level security;
alter table public.refunds enable row level security;
alter table public.receipts enable row level security;
alter table public.doctor_reviews enable row level security;

create policy clinical_encounters_read on public.clinical_encounters for select to authenticated
  using (private.owns_care_appointment(appointment_id, true) or private.is_released_encounter_patient(id));

create policy treatment_records_read on public.treatment_records for select to authenticated
  using (private.is_linked_doctor(author_practitioner_id)
    or (release_status = 'released' and private.is_released_encounter_patient(encounter_id)));

create policy treatment_record_notes_read on private.treatment_record_notes for select to authenticated
  using (private.is_treatment_practitioner(treatment_record_id));

create policy prescriptions_read on public.prescriptions for select to authenticated
  using (private.can_read_prescription(id));

create policy prescription_items_read on public.prescription_items for select to authenticated
  using (private.can_read_prescription(prescription_id));

create policy medical_documents_read on public.medical_documents for select to authenticated
  using (
    (practitioner_id is not null and private.is_linked_doctor(practitioner_id)
      and (appointment_id is null or private.owns_care_appointment(appointment_id, true)))
    or (visibility_status = 'released' and private.is_linked_patient(patient_id))
  );

create policy payments_read on public.payments for select to authenticated
  using (private.owns_care_appointment(appointment_id, false));

create policy refunds_read on public.refunds for select to authenticated
  using (private.owns_care_payment(payment_id));

create policy receipts_read on public.receipts for select to authenticated
  using (private.owns_care_payment(payment_id));

create policy doctor_reviews_read on public.doctor_reviews for select to authenticated
  using (private.is_linked_patient(patient_id));

revoke all on table public.clinical_encounters, public.treatment_records, private.treatment_record_notes,
  public.prescriptions, public.prescription_items, public.medical_documents, public.payments, public.payment_events,
  public.refunds, public.receipts, public.doctor_reviews, private.doctor_review_totals
  from public, anon, authenticated, service_role;

grant select on public.clinical_encounters, public.treatment_records, private.treatment_record_notes,
  public.prescriptions, public.prescription_items to authenticated;
grant select (id, patient_id, appointment_id, encounter_id, document_type, visibility_status, created_at)
  on public.medical_documents to authenticated;
grant select (id, appointment_id, amount_minor_units, currency, payment_status, verified_at, refunded_minor_units, created_at)
  on public.payments to authenticated;
grant select (id, payment_id, refund_amount_minor_units, refund_status, created_at, completed_at)
  on public.refunds to authenticated;
grant select (id, payment_id, receipt_reference, issued_at) on public.receipts to authenticated;
grant select (id, appointment_id, patient_id, doctor_id, rating, review_text, anonymity_preference, moderation_status,
  published_at, created_at, updated_at) on public.doctor_reviews to authenticated;

grant select, insert, update on public.clinical_encounters, public.treatment_records, private.treatment_record_notes,
  public.prescriptions, public.medical_documents to service_role;
grant select, insert, update, delete on public.prescription_items to service_role;
grant select, insert on public.payment_events, public.receipts, public.doctor_reviews to service_role;
grant update (processing_status, processed_at) on public.payment_events to service_role;
grant update (rating, review_text, anonymity_preference, moderation_status, moderated_by, moderated_at, published_at)
  on public.doctor_reviews to service_role;

grant select on public.payments, public.refunds, private.doctor_review_totals to service_role;
grant insert (id, appointment_id, payment_provider, provider_order_id, provider_payment_id, idempotency_key,
  amount_minor_units, currency, payment_status, verified_at) on public.payments to service_role;
grant update (provider_order_id, provider_payment_id, payment_status, verified_at) on public.payments to service_role;
grant insert (id, payment_id, payment_provider, provider_refund_id, idempotency_key,
  refund_amount_minor_units, refund_reason, refund_status, completed_at) on public.refunds to service_role;
grant update (provider_refund_id, refund_status, completed_at) on public.refunds to service_role;

revoke all on function private.is_linked_patient(uuid), private.owns_care_appointment(uuid, boolean),
  private.can_read_prescription(uuid), private.is_treatment_practitioner(uuid),
  private.is_released_encounter_patient(uuid), private.owns_care_payment(uuid),
  private.check_prescription_publication(), private.check_prescription_item_draft(),
  private.preserve_payment_identity(), private.account_for_refund(), private.require_verified_receipt_payment(),
  private.verify_review_appointment() from public, anon, authenticated, service_role;

grant execute on function private.is_linked_patient(uuid), private.owns_care_appointment(uuid, boolean),
  private.can_read_prescription(uuid), private.is_treatment_practitioner(uuid),
  private.is_released_encounter_patient(uuid), private.owns_care_payment(uuid) to authenticated;

-- Paid appointments cannot be confirmed by a client or from an unverified payment.
create function private.require_appointment_settlement() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if new.status = 'confirmed' and old.status <> 'confirmed' and new.agreed_fee_minor_units > 0 then
    perform p.id from public.payments p
      where p.appointment_id = new.id and p.payment_status = 'verified'
        and p.verified_at <= new.confirmed_at and p.refund_reserved_minor_units = 0
      for update;
    if not found then
      raise exception 'Appointment confirmation requires verified settlement' using errcode = '23514';
    end if;
  end if;
  return null;
end;
$$;
revoke all on function private.require_appointment_settlement() from public, anon, authenticated;
create trigger appointments_require_settlement after update of status on public.appointments
  for each row execute function private.require_appointment_settlement();

create trigger doctor_profiles_updated before update on public.doctor_profiles
  for each row execute function private.set_updated_at();
create trigger clinics_updated before update on public.clinics
  for each row execute function private.set_updated_at();
create trigger therapies_updated before update on public.therapies
  for each row execute function private.set_updated_at();
create trigger doctor_services_updated before update on public.doctor_services
  for each row execute function private.set_updated_at();

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_user_id uuid not null references public.profiles(id),
  notification_type text not null check (length(btrim(notification_type)) between 1 and 80),
  message text not null check (length(btrim(message)) between 1 and 500),
  read_at timestamptz,
  created_at timestamptz not null default now(),
  check (read_at is null or read_at >= created_at)
);
create index notifications_recipient_idx on public.notifications (recipient_user_id, created_at desc);

create table private.consent_records (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patient_profiles(id),
  appointment_id uuid,
  consent_type text not null check (length(btrim(consent_type)) between 1 and 80),
  policy_version text not null check (length(btrim(policy_version)) between 1 and 120),
  recorded_at timestamptz not null default now(),
  recorded_by uuid not null references public.profiles(id),
  withdrawn_at timestamptz check (withdrawn_at >= recorded_at)
);
alter table public.appointments add unique (id, patient_id);
alter table private.consent_records add foreign key (appointment_id, patient_id)
  references public.appointments (id, patient_id);
create index consent_records_patient_idx on private.consent_records (patient_id, recorded_at desc);
create index consent_records_appointment_idx on private.consent_records (appointment_id);
create index consent_records_actor_idx on private.consent_records (recorded_by);

create table private.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.profiles(id),
  action text not null check (length(btrim(action)) between 1 and 100),
  entity_type text not null check (length(btrim(entity_type)) between 1 and 100),
  entity_id uuid not null,
  occurred_at timestamptz not null default clock_timestamp()
);
create index audit_log_actor_idx on private.audit_log (actor_user_id, occurred_at desc);
create index audit_log_entity_idx on private.audit_log (entity_type, entity_id, occurred_at desc);

alter table public.notifications enable row level security;
alter table private.consent_records enable row level security;
alter table private.audit_log enable row level security;
revoke all on table public.notifications, private.consent_records, private.audit_log
  from public, anon, authenticated, service_role;
grant select on public.notifications to authenticated;
grant select, insert on public.notifications, private.consent_records, private.audit_log to service_role;
grant update (read_at) on public.notifications to service_role;
grant update (withdrawn_at) on private.consent_records to service_role;

create policy read_own_notifications on public.notifications for select to authenticated
  using (recipient_user_id = (select auth.uid()) and exists (
    select 1 from public.profiles p where p.id = notifications.recipient_user_id
  ));

-- Private scheduling data stays off the Data API. Trusted writes still validate the live offer.
create function private.validate_appointment_booking() returns trigger
language plpgsql set search_path = ''
as $$
declare
  offered record;
  local_start timestamp;
  local_end timestamp;
begin
  select ds.duration_minutes, ds.fee_minor_units, ds.currency, c.timezone, c.clinic_name,
         d.full_name, s.service_name
  into offered
  from public.doctor_services ds
  join public.doctor_clinics dc on dc.doctor_id = ds.doctor_id and dc.clinic_id = ds.clinic_id
  join public.doctor_profiles d on d.id = ds.doctor_id
  join public.clinics c on c.id = ds.clinic_id
  join public.services s on s.id = ds.service_id
  left join public.therapies t on t.id = s.therapy_id
  left join public.therapy_categories tc on tc.id = t.category_id
  where ds.id = new.service_offering_id and ds.doctor_id = new.doctor_id and ds.clinic_id = new.clinic_id
    and ds.is_bookable and ds.status = 'active' and dc.status = 'active'
    and d.verification_status = 'verified' and d.publication_status = 'published' and d.account_status = 'active'
    and c.status = 'active' and s.status = 'active'
    and (s.therapy_id is null or (t.clinical_review_status = 'approved'
      and t.publication_status = 'published' and tc.status = 'active'));

  if not found or new.agreed_fee_minor_units is distinct from offered.fee_minor_units
    or new.currency is distinct from offered.currency
    or new.scheduled_end_at is distinct from new.scheduled_start_at + make_interval(mins => offered.duration_minutes) then
    raise exception 'Appointment must match a current bookable offer' using errcode = '23514';
  end if;
  new.service_snapshot := offered.service_name;
  new.practitioner_snapshot := offered.full_name;
  new.clinic_snapshot := offered.clinic_name;

  local_start := new.scheduled_start_at at time zone offered.timezone;
  local_end := new.scheduled_end_at at time zone offered.timezone;
  if exists (
    select 1 from private.doctor_availability_exceptions e
      where e.doctor_id = new.doctor_id and (e.clinic_id is null or e.clinic_id = new.clinic_id)
        and e.exception_type = 'unavailable'
        and e.start_at < new.scheduled_end_at and e.end_at > new.scheduled_start_at
  ) or not (
    exists (
      select 1 from private.doctor_availability_exceptions e
        where e.doctor_id = new.doctor_id and e.clinic_id = new.clinic_id
          and e.exception_type = 'extra_availability'
          and e.start_at <= new.scheduled_start_at and e.end_at >= new.scheduled_end_at
    ) or exists (
      select 1 from private.doctor_availability_rules r
        where r.doctor_id = new.doctor_id and r.clinic_id = new.clinic_id and r.is_active
          and r.weekday = extract(isodow from local_start)
          and r.effective_from <= local_start::date
          and (r.effective_until is null or r.effective_until >= local_start::date)
          and local_start >= local_start::date + r.starts_local
          and local_end <= local_start::date + r.ends_local
          and local_end > local_start
    )
  ) then
    raise exception 'Appointment is outside available hours' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.validate_appointment_booking() from public, anon, authenticated;
create trigger appointments_validate_booking before insert on public.appointments
  for each row execute function private.validate_appointment_booking();

create function private.require_confirmed_care() returns trigger
language plpgsql set search_path = ''
as $$
declare
  care_appointment_id uuid := new.appointment_id;
begin
  if tg_table_name = 'medical_documents' and care_appointment_id is null then
    select ce.appointment_id into care_appointment_id from public.clinical_encounters ce where ce.id = new.encounter_id;
  end if;
  if care_appointment_id is not null and not exists (
    select 1 from public.appointments a where a.id = care_appointment_id and a.confirmed_at is not null
      and a.status in ('confirmed','in_progress','completed')
  ) then
    raise exception 'Clinical records require a confirmed care appointment' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.require_confirmed_care() from public, anon, authenticated;
create trigger clinical_encounter_requires_care before insert or update of appointment_id on public.clinical_encounters
  for each row execute function private.require_confirmed_care();
create trigger medical_document_requires_care before insert or update of appointment_id, encounter_id on public.medical_documents
  for each row execute function private.require_confirmed_care();

-- Linking directory records is one-way. A later identity transfer requires a separate audited migration.
create function private.preserve_account_link() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if old.user_id is not null and new.user_id is distinct from old.user_id then
    raise exception 'An established account link cannot be reassigned' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.preserve_account_link() from public, anon, authenticated;
create trigger patient_profile_preserve_account before update of user_id on public.patient_profiles
  for each row execute function private.preserve_account_link();
create trigger doctor_profile_preserve_account before update of user_id on public.doctor_profiles
  for each row execute function private.preserve_account_link();

-- An explicit transition releases expired windows from both exclusion constraints.
create function public.expire_appointment_holds() returns bigint
language sql security invoker set search_path = ''
as $$
  with expired as (
    update public.appointments
      set status = 'expired'
      where status in ('held','payment_pending') and hold_expires_at <= statement_timestamp()
      returning id
  )
  select count(*) from expired;
$$;
revoke all on function public.expire_appointment_holds() from public, anon, authenticated;
grant execute on function public.expire_appointment_holds() to service_role;
