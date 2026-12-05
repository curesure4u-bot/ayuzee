-- Synthetic local acceptance. All records are rolled back.
begin;

insert into auth.users (id, email, email_confirmed_at, raw_user_meta_data)
select ('20000000-0000-4000-8000-' || lpad(actor::text, 12, '0'))::uuid,
  'v2-dashboard-' || actor || '@example.invalid', now(), '{}'::jsonb
from generate_series(1, 7) actor;

insert into auth.sessions (id, user_id)
select id, id from auth.users where email like 'v2-dashboard-%@example.invalid';
insert into auth.mfa_factors(id, user_id, factor_type, status, created_at, updated_at)
values ('20000000-0000-4000-8000-000000000061', '20000000-0000-4000-8000-000000000004',
  'totp', 'verified', now(), now());
insert into public.profiles(id, display_name)
select id, 'Synthetic ' || split_part(email, '@', 1) from auth.users where email like 'v2-dashboard-%@example.invalid';

insert into private.account_roles(user_id, role)
select ('20000000-0000-4000-8000-' || lpad(actor::text, 12, '0'))::uuid, role
from (values (1,'patient'), (2,'doctor'), (3,'therapist'), (4,'therapist'), (5,'doctor'), (6,'patient'), (7,'therapist')) actors(actor, role);

insert into public.patient_profiles(id, user_id, full_name) values
('20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','Patient A'),
('20000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000006','Patient B');
insert into public.doctor_profiles(id, user_id, full_name, verification_status, publication_status) values
('20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002','Doctor A','verified','published'),
('20000000-0000-4000-8000-000000000005','20000000-0000-4000-8000-000000000005','Doctor B','verified','published');
insert into private.phase2_therapist_profiles(id, user_id, verification_status) values
('20000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003','verified'),
('20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000004','verified');

insert into public.clinics(id, clinic_name, city, status)
values ('20000000-0000-4000-8000-000000000011','Synthetic clinic','Test city','active');
insert into public.doctor_clinics(doctor_id, clinic_id, status)
values ('20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000011','active');
insert into public.services(id, service_name, service_type, status)
values ('20000000-0000-4000-8000-000000000012','Synthetic consultation','consultation','active');
insert into public.doctor_services(id, doctor_id, clinic_id, service_id, duration_minutes, fee_minor_units, currency, consultation_mode, is_bookable, status)
values ('20000000-0000-4000-8000-000000000013','20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000011',
  '20000000-0000-4000-8000-000000000012',30,0,'INR','in_person',true,'active');
insert into private.doctor_availability_exceptions(doctor_id, clinic_id, start_at, end_at, exception_type)
values ('20000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000011',
  now() + interval '1 hour', now() + interval '5 hours', 'extra_availability');
insert into public.appointments(id, patient_id, doctor_id, clinic_id, service_offering_id, scheduled_start_at, scheduled_end_at,
  hold_expires_at, idempotency_key, booking_origin, agreed_fee_minor_units, currency)
select visit.id, visit.patient_id, '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000011',
  '20000000-0000-4000-8000-000000000013', now() + visit.starts, now() + visit.starts + interval '30 minutes',
  now() + interval '15 minutes', gen_random_uuid(), 'doctor', 0, 'INR'
from (values
  ('20000000-0000-4000-8000-000000000021'::uuid,'20000000-0000-4000-8000-000000000001'::uuid,interval '2 hours'),
  ('20000000-0000-4000-8000-000000000022'::uuid,'20000000-0000-4000-8000-000000000006'::uuid,interval '4 hours')
) visit(id, patient_id, starts);
update public.appointments set status = 'confirmed' where id = '20000000-0000-4000-8000-000000000021';
update public.appointments set status = 'in_progress' where id = '20000000-0000-4000-8000-000000000021';

insert into public.appointment_intake(appointment_id, consultation_reason)
values ('20000000-0000-4000-8000-000000000021','Synthetic intake visible to the assigned doctor');

insert into private.phase2_treatment_programmes(id, patient_id, doctor_id, appointment_id, therapist_id, title,
  source, status, instructions, total_sessions) values
  ('20000000-0000-4000-8000-000000000031','20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',
   '20000000-0000-4000-8000-000000000021','20000000-0000-4000-8000-000000000003',
   'Synthetic active programme','doctor_referral','active','Shared treatment instructions',3),
  ('20000000-0000-4000-8000-000000000032','20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000002',
   '20000000-0000-4000-8000-000000000021','20000000-0000-4000-8000-000000000003',
   'Synthetic referral','doctor_referral','referred','Plan awaiting acceptance',2),
  ('20000000-0000-4000-8000-000000000033','20000000-0000-4000-8000-000000000006',null,null,'20000000-0000-4000-8000-000000000004',
   'Unrelated programme','direct_booking','active',null,1);
insert into private.phase2_treatment_programmes(patient_id, therapist_id, title, source, status, total_sessions, created_at)
select '20000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000003',
  'Synthetic cancelled programme ' || item, 'direct_booking', 'cancelled', 1, now() + interval '1 second'
from generate_series(1, 35) item;

do $$
begin
  begin
    insert into private.phase2_treatment_programmes(patient_id,doctor_id,appointment_id,title,source,status,total_sessions)
    values ('20000000-0000-4000-8000-000000000006','20000000-0000-4000-8000-000000000002',
      '20000000-0000-4000-8000-000000000022','Held visit referral','doctor_referral','awaiting_selection',2);
    raise exception 'Held appointment yielded a treatment referral';
  exception when check_violation then null; end;

  begin
    insert into private.phase2_treatment_programmes(patient_id,therapist_id,title,source,status,total_sessions)
    values ('20000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000003',
      'Oversized programme','direct_booking','active',41);
    raise exception 'Programme exceeded forty sessions';
  exception when check_violation then null; end;
end;
$$;

insert into private.phase2_therapy_sessions(id, programme_id, total_sessions, session_number, status,
  starts_at, ends_at, started_at, completed_at, patient_summary, released_at) values
  ('20000000-0000-4000-8000-000000000041','20000000-0000-4000-8000-000000000031',3,1,'completed',
   now()-interval '3 hours',now()-interval '150 minutes',now()-interval '3 hours',now()-interval '150 minutes','Released summary',now()-interval '2 hours'),
  ('20000000-0000-4000-8000-000000000042','20000000-0000-4000-8000-000000000031',3,2,'completed',
   now()-interval '1 hour',now()-interval '30 minutes',now()-interval '1 hour',now()-interval '30 minutes','Unreleased summary',null),
  ('20000000-0000-4000-8000-000000000043','20000000-0000-4000-8000-000000000031',3,3,'scheduled',
   now()+interval '2 hours',now()+interval '150 minutes',null,null,null,null);

insert into public.notifications(id, recipient_user_id, notification_type, message) values
('20000000-0000-4000-8000-000000000051','20000000-0000-4000-8000-000000000002','dashboard_test','Synthetic doctor notice'),
('20000000-0000-4000-8000-000000000052','20000000-0000-4000-8000-000000000003','dashboard_test','Synthetic therapist notice');

set local role anon;
do $$
begin
  if has_function_privilege(current_user, 'public.phase2_doctor_dashboard()', 'EXECUTE')
    or has_function_privilege(current_user, 'public.phase2_mark_notice(uuid)', 'EXECUTE')
  then raise exception 'Anonymous dashboard boundary failed'; end if;
end;
$$;
reset role;

set local role authenticated;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000002","session_id":"20000000-0000-4000-8000-000000000002"}';
do $$
declare
  dashboard jsonb := public.phase2_doctor_dashboard();
  visit jsonb := public.phase2_doctor_visit('20000000-0000-4000-8000-000000000021');
  first_read timestamptz;
begin
  if dashboard->'identity'->>'name' is distinct from 'Doctor A'
    or dashboard->'counts'->>'active' is distinct from '1'
    or jsonb_array_length(dashboard->'programmes') is distinct from 1
    or dashboard->'earnings' is distinct from 'null'::jsonb
    or jsonb_array_length(dashboard->'queue') is distinct from 2
    or dashboard->'queue'->0->>'href' is distinct from '/workspace/doctor/consultations/20000000-0000-4000-8000-000000000021'
    or jsonb_array_length(public.phase2_doctor_schedule()) is distinct from 1
    or jsonb_array_length(public.phase2_doctor_patients()) is distinct from 1
    or public.phase2_doctor_visit('20000000-0000-4000-8000-000000000022') is not null
    or visit->'context'->0->>'value' is distinct from 'Synthetic intake visible to the assigned doctor'
    or jsonb_array_length(public.phase2_therapy_updates()) is distinct from 1
  then raise exception 'Doctor dashboard, schedule, queue, or visit contract failed'; end if;

  perform public.phase2_mark_notice('20000000-0000-4000-8000-000000000051');
  select read_at into first_read from public.notifications where id = '20000000-0000-4000-8000-000000000051';
  perform public.phase2_mark_notice('20000000-0000-4000-8000-000000000051');
  if first_read is null or first_read is distinct from (select read_at from public.notifications where id = '20000000-0000-4000-8000-000000000051') then
    raise exception 'Own notice read is not idempotent';
  end if;
  begin
    perform public.phase2_mark_notice('20000000-0000-4000-8000-000000000052');
    raise exception 'Actor marked another recipient notice';
  exception when insufficient_privilege then null; end;
end;
$$;

set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000003","session_id":"20000000-0000-4000-8000-000000000003"}';
do $$
declare
  dashboard jsonb := public.phase2_therapy_dashboard();
  visit jsonb := public.phase2_therapy_visit('20000000-0000-4000-8000-000000000041');
begin
  if dashboard->'identity'->>'verified' is distinct from 'true'
    or dashboard->'counts'->>'active' is distinct from '1'
    or dashboard->'counts'->>'completed' is distinct from '2'
    or dashboard->'next'->>'id' is distinct from '20000000-0000-4000-8000-000000000043'
    or jsonb_array_length(dashboard->'queue') is distinct from 1
    or dashboard->'programmes'->0->>'id' is distinct from '20000000-0000-4000-8000-000000000031'
    or public.phase2_programmes('therapist', status_name => 'referred')->0->>'id' is distinct from '20000000-0000-4000-8000-000000000032'
    or jsonb_array_length(public.phase2_therapy_schedule()) is distinct from 3
    or visit->'fields'->>'summary' is distinct from 'Released summary'
    or public.phase2_therapy_visit('20000000-0000-4000-8000-000000000042')->'fields'->>'summary' is distinct from ''
    or public.phase2_programmes('therapist', '20000000-0000-4000-8000-000000000032')->0 ? 'instructions'
    or has_table_privilege(current_user, 'private.phase2_therapy_sessions', 'SELECT')
  then raise exception 'Therapist dashboard, assignment, or release boundary failed'; end if;
  begin
    perform public.phase2_doctor_dashboard();
    raise exception 'Therapist read a doctor dashboard';
  exception when insufficient_privilege then null; end;
end;
$$;

set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000004","session_id":"20000000-0000-4000-8000-000000000004","aal":"aal1"}';
do $$
begin
  if public.account_effective_roles()->'roles' is distinct from '["therapist"]'::jsonb then
    raise exception 'Practitioner AAL guard changed login role discovery';
  end if;
  begin
    perform public.phase2_therapy_dashboard();
    raise exception 'Enrolled therapist accessed dashboard at AAL1';
  exception when insufficient_privilege then null; end;
  begin
    perform public.phase2_programmes('therapist');
    raise exception 'Enrolled therapist accessed programmes at AAL1';
  exception when insufficient_privilege then null; end;
end;
$$;
set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000004","session_id":"20000000-0000-4000-8000-000000000004","aal":"aal2"}';
do $$
begin
  if public.phase2_therapy_dashboard()->'identity'->>'verified' is distinct from 'true'
    or public.phase2_therapy_visit('20000000-0000-4000-8000-000000000041') is not null
    or public.phase2_programmes('therapist', '20000000-0000-4000-8000-000000000031') is distinct from '[]'::jsonb
  then raise exception 'Unassigned therapist saw another programme'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000005","session_id":"20000000-0000-4000-8000-000000000005"}';
do $$
begin
  if public.phase2_doctor_visit('20000000-0000-4000-8000-000000000021') is not null
    or public.phase2_doctor_patients() is distinct from '[]'::jsonb
    or public.phase2_therapy_updates() is distinct from '[]'::jsonb
  then raise exception 'Unassigned doctor saw another practice'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000006","session_id":"20000000-0000-4000-8000-000000000006"}';
do $$
begin
  if public.phase2_programmes('patient', '20000000-0000-4000-8000-000000000031') is distinct from '[]'::jsonb
    or jsonb_array_length(public.phase2_programmes('patient')) is distinct from 1
  then raise exception 'Patient programme scope failed'; end if;
end;
$$;

set local request.jwt.claims = '{"sub":"20000000-0000-4000-8000-000000000007","session_id":"20000000-0000-4000-8000-000000000007"}';
do $$
declare
  dashboard jsonb := public.phase2_therapy_dashboard();
begin
  if dashboard->'identity'->>'verified' is distinct from 'false'
    or dashboard->'next' is distinct from 'null'::jsonb or dashboard->'schedule' is distinct from '[]'::jsonb
  then raise exception 'Unlinked therapist access boundary failed'; end if;
end;
$$;

rollback;
