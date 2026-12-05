-- Synthetic fresh V2 acceptance for the service-only boundary. Rolls back every fixture.
begin;

insert into auth.users(id, email, email_confirmed_at, raw_user_meta_data)
select ('40000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid,
  'v2-admin-fixture-' || n || '@example.invalid', now(), '{"role":"super_admin"}'::jsonb
from generate_series(1,10) n;
insert into public.profiles(id,display_name)
select id, 'Synthetic Phase 4 ' || split_part(email,'@',1)
from auth.users where email like 'v2-admin-fixture-%@example.invalid';
insert into private.account_roles(user_id,role)
select ('40000000-0000-4000-8000-' || lpad(n::text,12,'0'))::uuid, role
from (values (1,'admin'),(2,'doctor_admin'),(3,'orders_admin'),(6,'doctor_admin'),
  (7,'admin'),(8,'admin'),(9,'doctor')) as roles(n,role);
insert into auth.mfa_factors(id,user_id,factor_type,status,created_at,updated_at)
select id,id,'totp','verified', now(),now() from public.profiles where display_name like 'Synthetic Phase 4 %';
insert into auth.sessions(id,user_id,factor_id,aal,not_after)
select p.id,p.id,p.id,'aal2',now() + interval '1 hour'
from public.profiles p where display_name like 'Synthetic Phase 4 %';
update auth.sessions set aal = 'aal1' where id = '40000000-0000-4000-8000-000000000007';
insert into auth.mfa_amr_claims(id,session_id,authentication_method,created_at,updated_at)
select p.id,p.id,'totp',now(),now() from public.profiles p
where display_name like 'Synthetic Phase 4 %' and p.id <> '40000000-0000-4000-8000-000000000008';

insert into public.doctor_profiles(id,user_id,full_name,verification_status) values
('40000000-0000-4000-8000-000000000014','40000000-0000-4000-8000-000000000004','Submitted doctor','pending'),
('40000000-0000-4000-8000-000000000016','40000000-0000-4000-8000-000000000006','Reviewer applicant','pending'),
('40000000-0000-4000-8000-000000000019','40000000-0000-4000-8000-000000000009','Verified doctor','verified'),
('40000000-0000-4000-8000-000000000020','40000000-0000-4000-8000-000000000010','Pending unsubmitted doctor','pending');
insert into private.phase2_therapist_profiles(id,user_id)
values ('40000000-0000-4000-8000-000000000015','40000000-0000-4000-8000-000000000005');
insert into private.doctor_registrations(doctor_id,registration_authority,registration_number,
  evidence_object_key,expires_on,verified_at,verified_by)
values ('40000000-0000-4000-8000-000000000014','Synthetic board','synthetic-hidden-registration',
  'synthetic-hidden-document',(now() at time zone 'Asia/Kolkata')::date + 5,now(),'40000000-0000-4000-8000-000000000002');

insert into private.phase4_practitioner_reviews(doctor_id,submission_reference)
values ('40000000-0000-4000-8000-000000000014','synthetic-application-doctor'),
       ('40000000-0000-4000-8000-000000000016','synthetic-application-self');
insert into private.phase4_practitioner_reviews(therapist_id,submission_reference)
values ('40000000-0000-4000-8000-000000000015','synthetic-application-therapist');

do $$
begin
  if exists (
    select 1 from pg_proc function_row join pg_namespace namespace_row on namespace_row.oid = function_row.pronamespace
    where namespace_row.nspname in ('public','private') and left(function_row.proname,7) = 'phase4_'
      and (has_function_privilege('anon',function_row.oid,'execute')
        or (has_function_privilege('authenticated',function_row.oid,'execute') and not (
          namespace_row.nspname = 'public' and function_row.proname in (
            'phase4_applicant_status','phase4_applicant_submit','phase4_doctor_price_offerings','phase4_doctor_price_submit'
          )
        )))
  ) then raise exception 'A privileged admin function is browser callable'; end if;
end;
$$;

set local role service_role;
do $$
declare
  broad constant uuid := '40000000-0000-4000-8000-000000000001';
  reviewer constant uuid := '40000000-0000-4000-8000-000000000002';
  order_admin constant uuid := '40000000-0000-4000-8000-000000000003';
  applicant constant uuid := '40000000-0000-4000-8000-000000000004';
  self_reviewer constant uuid := '40000000-0000-4000-8000-000000000006';
  actor_aal1 constant uuid := '40000000-0000-4000-8000-000000000007';
  actor_without_amr constant uuid := '40000000-0000-4000-8000-000000000008';
  doctor constant uuid := '40000000-0000-4000-8000-000000000014';
  therapist constant uuid := '40000000-0000-4000-8000-000000000015';
  self_doctor constant uuid := '40000000-0000-4000-8000-000000000016';
  unsubmitted constant uuid := '40000000-0000-4000-8000-000000000020';
  overview jsonb;
  detail jsonb;
  product jsonb := '{"name":"Synthetic phase 4 product","slug":"synthetic-phase4-product","description":"Local test fixture","brand":"Fixture","manufacturer":"Fixture","category":"Fixture","formulation":"Fixture"}';
  saved jsonb;
begin
  overview := public.phase4_store_manage(order_admin, order_admin, 'admin_overview', '{}');
  if overview->'capabilities' is distinct from '{"catalogue":false,"orders":true}'::jsonb then
    raise exception 'Order operator received catalogue permissions';
  end if;
  begin
    perform public.phase4_store_manage(order_admin, order_admin, 'admin_product_save', jsonb_build_object('details', product));
    raise exception 'An order operator wrote catalogue data';
  exception when insufficient_privilege then null;
  end;
  saved := public.phase4_store_manage(broad, broad, 'admin_product_save', jsonb_build_object('details', product));
  if jsonb_typeof(saved) is distinct from 'string' then raise exception 'Store gateway did not save the draft'; end if;

  overview := public.phase4_admin_overview(broad,broad);
  if overview->>'pendingApprovals' is distinct from '3' or overview->>'activePractitioners' is distinct from '1'
    or overview->>'appointmentsToday' is distinct from '0' or overview->>'openStoreOrders' is distinct from '0'
    or jsonb_array_length(overview->'inbox') is distinct from 2
    or jsonb_array_length(overview->'applications') is distinct from 3
  then raise exception 'Unscoped or incorrect dashboard projection'; end if;

  overview := public.phase4_admin_overview(reviewer,reviewer);
  if overview->>'pendingApprovals' is distinct from '2' or overview->'appointmentsToday' is distinct from 'null'::jsonb
    or overview->'openStoreOrders' is distinct from 'null'::jsonb
    or jsonb_array_length(overview->'applications') is distinct from 2 then
    raise exception 'Doctor reviewer obtained other domain aggregates'; end if;
  overview := public.phase4_admin_overview(order_admin,order_admin);
  if overview->'pendingApprovals' is distinct from 'null'::jsonb
    or overview->'applications' is distinct from '[]'::jsonb or overview->>'openStoreOrders' is distinct from '0' then
    raise exception 'Orders administrator obtained clinical information'; end if;

  detail := public.phase4_practitioner_review(reviewer,reviewer,'doctor',doctor);
  if detail->>'canApprove' is distinct from 'false' or detail->>'authority' is distinct from 'Synthetic board'
    or detail->>'registryStatus' is distinct from 'verified' or detail->>'revision' is distinct from '0'
    or detail::text like '%synthetic-hidden-%' or jsonb_array_length(detail->'checks') is distinct from 3 then
    raise exception 'Reviewer detail is not safe or correct'; end if;
  if public.phase4_practitioner_review(reviewer,reviewer,'doctor',unsubmitted) is not null then
    raise exception 'An unsubmitted profile appeared as a submitted application'; end if;

  begin
    perform public.phase4_admin_overview(reviewer, broad);
    raise exception 'Another user session was accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.phase4_admin_overview(actor_aal1,actor_aal1);
    raise exception 'AAL1 was accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.phase4_admin_overview(actor_without_amr,actor_without_amr);
    raise exception 'Missing TOTP method was accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform public.phase4_admin_overview(applicant,applicant);
    raise exception 'Profile metadata granted administrative authority';
  exception when insufficient_privilege then null; end;
  begin
    perform public.phase4_practitioner_review(reviewer,reviewer,'therapist',therapist);
    raise exception 'Doctor reviewer accessed therapist application';
  exception when insufficient_privilege then null; end;
  begin
    perform public.phase4_practitioner_request_correction(self_reviewer,self_reviewer,'doctor',self_doctor,0,'Synthetic self request');
    raise exception 'Reviewer modified their own application';
  exception when insufficient_privilege then null; end;
  begin
    perform public.phase4_practitioner_request_correction(reviewer,reviewer,'doctor',unsubmitted,0,'Synthetic unsubmitted request');
    raise exception 'Reviewer modified an unsubmitted profile';
  exception when insufficient_privilege then null; end;

  detail := public.phase4_practitioner_request_correction(reviewer,reviewer,'doctor',doctor,0,'Synthetic evidence correction');
  if detail->>'status' is distinct from 'action_required' or detail->>'revision' is distinct from '1'
    or detail->>'canApprove' is distinct from 'false'
    or public.phase4_admin_overview(broad,broad)->>'pendingApprovals' is distinct from '2' then
    raise exception 'Correction state or queue count did not change'; end if;
  begin
    perform public.phase4_practitioner_request_correction(reviewer,reviewer,'doctor',doctor,0,'Synthetic stale request');
    raise exception 'A stale correction was accepted';
  exception when serialization_failure then null; end;
  begin
    perform public.phase4_practitioner_request_correction(reviewer,reviewer,'doctor',doctor,1,'Synthetic duplicate request');
    raise exception 'A second correction was accepted';
  exception when check_violation then null; end;
end;
$$;
reset role;

do $$
begin
  if not exists (select 1 from private.audit_log a join private.phase4_practitioner_reviews review on review.id = a.entity_id
    where a.actor_user_id = '40000000-0000-4000-8000-000000000002'
      and a.action = 'phase4_practitioner_correction_requested' and review.correction_reason = 'Synthetic evidence correction')
    or (select verification_status from public.doctor_profiles where id = '40000000-0000-4000-8000-000000000014') <> 'pending'
    or exists (select 1 from private.account_roles where user_id = '40000000-0000-4000-8000-000000000004')
  then raise exception 'Correction failed to audit or granted unsupported privileges'; end if;
  if (select count(*) from private.audit_log a join private.phase3_store_products p on p.id = a.entity_id
    where a.actor_user_id = '40000000-0000-4000-8000-000000000001' and a.action = 'store_product_saved'
      and p.slug = 'synthetic-phase4-product' and p.publication_status = 'draft') <> 1 then
    raise exception 'Store gateway did not retain the exact authenticated actor audit';
  end if;
end;
$$;

rollback;
