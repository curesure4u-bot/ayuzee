-- Run only against an empty V2 development project. The transaction rolls back every fixture.
begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
values
  ('00000000-0000-4000-8000-000000000001', 'v2-foundation-patient-a@example.invalid', now(), '{"role":"super_admin"}'),
  ('00000000-0000-4000-8000-000000000002', 'v2-foundation-patient-b@example.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-000000000003', 'v2-foundation-doctor@example.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-000000000004', 'v2-foundation-staff@example.invalid', now(), '{}'),
  ('00000000-0000-4000-8000-000000000005', 'v2-foundation-unassigned@example.invalid', now(), '{}');
insert into auth.sessions (id, user_id)
select id, id from auth.users where email like 'v2-foundation-%@example.invalid';
insert into public.profiles (id, display_name)
select id, 'Synthetic QA identity' from auth.users where email like 'v2-foundation-%@example.invalid';
insert into private.account_roles (user_id, role) values
  ('00000000-0000-4000-8000-000000000001', 'patient'),
  ('00000000-0000-4000-8000-000000000002', 'patient'),
  ('00000000-0000-4000-8000-000000000003', 'doctor'),
  ('00000000-0000-4000-8000-000000000004', 'admin'),
  ('00000000-0000-4000-8000-000000000005', 'doctor');
insert into public.patient_profiles (id, user_id, full_name) values
  ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','Synthetic patient A'),
  ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000002','Synthetic patient B');

insert into public.doctor_profiles (id, user_id, full_name, verification_status, publication_status) values
  ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000003','Synthetic published doctor','verified','published'),
  ('00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000005','Synthetic draft doctor','verified','draft');
insert into public.clinics (id, clinic_name, city, timezone, status) values
  ('00000000-0000-4000-8000-000000000011','Synthetic clinic A','Test city','UTC','active'),
  ('00000000-0000-4000-8000-000000000012','Synthetic clinic B','Test city','UTC','active');
insert into public.doctor_clinics (doctor_id, clinic_id, status)
select '00000000-0000-4000-8000-000000000003', id, 'active' from public.clinics where clinic_name like 'Synthetic clinic %';
insert into public.services (id, service_name, service_type, status) values
  ('00000000-0000-4000-8000-000000000013','Synthetic consultation','consultation','active');
insert into public.doctor_services (id, doctor_id, clinic_id, service_id, duration_minutes, fee_minor_units, currency, consultation_mode, is_bookable, status) values
  ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000013',30,1000,'INR','in_person',true,'active'),
  ('00000000-0000-4000-8000-000000000022','00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000013',30,1000,'INR','in_person',true,'active');
insert into private.doctor_availability_exceptions (doctor_id, clinic_id, start_at, end_at, exception_type)
select doctor_id, clinic_id, now() + interval '1 hour', now() + interval '5 hours', 'extra_availability'
from public.doctor_services where id in ('00000000-0000-4000-8000-000000000021','00000000-0000-4000-8000-000000000022');

set local role service_role;
insert into public.appointments (id, patient_id, doctor_id, clinic_id, service_offering_id, scheduled_start_at,
  scheduled_end_at, hold_expires_at, idempotency_key, booking_origin, agreed_fee_minor_units, currency)
values ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000001',
  '00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000011',
  '00000000-0000-4000-8000-000000000021', now()+interval '2 hours', now()+interval '150 minutes',
  now()+interval '15 minutes', gen_random_uuid(), 'doctor', 1000, 'INR');

do $$
begin
  begin
    insert into public.appointments (patient_id, doctor_id, clinic_id, service_offering_id, scheduled_start_at,
      scheduled_end_at, hold_expires_at, idempotency_key, booking_origin, agreed_fee_minor_units, currency)
    values ('00000000-0000-4000-8000-000000000002','00000000-0000-4000-8000-000000000003',
      '00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000022',
      now()+interval '2 hours', now()+interval '150 minutes', now()+interval '15 minutes', gen_random_uuid(), 'doctor', 1000, 'INR');
    raise exception 'Overlapping doctor holds were accepted across clinics';
  exception when exclusion_violation then null; end;
  begin
    update public.appointments set status='confirmed' where id='00000000-0000-4000-8000-000000000031';
    raise exception 'Confirmation without verified payment was accepted';
  exception when check_violation then null; end;
  begin
    insert into public.clinical_encounters (appointment_id, patient_id, practitioner_id)
    values ('00000000-0000-4000-8000-000000000031','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003');
    raise exception 'Clinical encounter on a pending hold was accepted';
  exception when check_violation then null; end;
  begin
    update public.patient_profiles set user_id='00000000-0000-4000-8000-000000000004' where id='00000000-0000-4000-8000-000000000001';
    raise exception 'An existing patient account was transferred';
  exception when check_violation then null; end;
end;
$$;

insert into public.payments (appointment_id, payment_provider, provider_payment_id, idempotency_key,
  amount_minor_units, currency, payment_status, verified_at)
values ('00000000-0000-4000-8000-000000000031', 'synthetic', 'v2-foundation-capture', gen_random_uuid(),
  1000, 'INR', 'verified', now());
update public.appointments set status='confirmed' where id='00000000-0000-4000-8000-000000000031';
insert into public.clinical_encounters (id, appointment_id, patient_id, practitioner_id)
values ('00000000-0000-4000-8000-000000000041','00000000-0000-4000-8000-000000000031',
  '00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003');
insert into public.treatment_records (id, encounter_id, author_practitioner_id, patient_visible_summary)
values ('00000000-0000-4000-8000-000000000051','00000000-0000-4000-8000-000000000041',
  '00000000-0000-4000-8000-000000000003','Synthetic draft summary');

reset role;
set local role anon;
do $$
begin
  if (select count(id) from public.doctor_profiles) <> 1
    or (select count(id) from public.doctor_services) <> 2
    or has_column_privilege(current_user, 'public.doctor_profiles', 'user_id', 'SELECT')
    or has_table_privilege(current_user, 'public.appointments', 'SELECT')
    or has_function_privilege(current_user, 'public.account_effective_roles()', 'EXECUTE')
  then raise exception 'Anonymous directory boundary failed'; end if;
end;
$$;

reset role;
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000001","aal":"aal1"}';
do $$
begin
  if public.account_effective_roles()->'roles' <> '["patient"]'::jsonb
    or (select count(*) from public.appointments) <> 1
    or (select count(*) from public.appointment_status_history) <> 2
    or (select count(*) from public.treatment_records) <> 0
    or (select count(id) from public.payments) <> 1
    or has_table_privilege(current_user, 'public.appointments', 'UPDATE')
    or has_column_privilege(current_user, 'public.payments', 'provider_payment_id', 'SELECT')
    or has_function_privilege(current_user, 'public.expire_appointment_holds()', 'EXECUTE')
  then raise exception 'Patient ownership or write boundary failed'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000002","session_id":"00000000-0000-4000-8000-000000000002"}';
do $$
begin
  if exists (select 1 from public.appointments) or exists (select id from public.payments)
  then raise exception 'A patient read another account''s records'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000003","session_id":"00000000-0000-4000-8000-000000000003"}';
do $$
begin
  if (select count(*) from public.appointments) <> 1
    or (select count(*) from public.treatment_records) <> 1
    or exists (select id from public.payments)
  then raise exception 'Assigned doctor read boundary failed'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000005","session_id":"00000000-0000-4000-8000-000000000005"}';
do $$
begin
  if exists (select 1 from public.appointments) or exists (select 1 from public.clinical_encounters)
  then raise exception 'An unassigned doctor read private care'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000004","session_id":"00000000-0000-4000-8000-000000000004","aal":"aal1"}';
do $$
begin
  if public.account_effective_roles()->'roles' <> '["admin"]'::jsonb or exists (select 1 from public.appointments)
  then raise exception 'Staff role projection or clinical boundary failed'; end if;
end;
$$;

reset role;
delete from auth.sessions where id='00000000-0000-4000-8000-000000000001';
set local role authenticated;
set local request.jwt.claims = '{"sub":"00000000-0000-4000-8000-000000000001","session_id":"00000000-0000-4000-8000-000000000001"}';
do $$
begin
  if public.account_effective_roles()->'roles' <> '[]'::jsonb
    or exists (select 1 from public.appointments) or exists (select 1 from public.profiles)
  then raise exception 'Revoked session retained access'; end if;
end;
$$;

reset role;
select 'V2 foundation assertions passed' as result;
rollback;
