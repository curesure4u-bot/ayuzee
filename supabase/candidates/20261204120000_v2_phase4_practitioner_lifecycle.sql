-- Local Phase 4 lifecycle candidate. Reuse the practitioner, credential, review, audit and notification relations.
alter table private.doctor_registrations
  alter column doctor_id drop not null,
  add column therapist_id uuid references private.phase2_therapist_profiles(id) on delete restrict,
  add constraint phase4_registration_practitioner check (num_nonnulls(doctor_id,therapist_id) = 1),
  add unique (therapist_id,registration_authority,registration_number);
alter table public.doctor_qualifications
  alter column doctor_id drop not null,
  add column therapist_id uuid references private.phase2_therapist_profiles(id) on delete restrict,
  add column evidence_reference text,
  add column verified_at timestamptz,
  add column verified_by uuid references public.profiles(id) on delete restrict,
  add constraint phase4_qualification_practitioner check (num_nonnulls(doctor_id,therapist_id) = 1);
create index phase4_registration_therapist_idx on private.doctor_registrations(therapist_id) where therapist_id is not null;
create index phase4_qualification_therapist_idx on public.doctor_qualifications(therapist_id) where therapist_id is not null;

-- The initial schema's only state-dependent CHECK was for two states. Replace it with the full lifecycle check.
alter table private.phase4_practitioner_reviews
  drop constraint phase4_practitioner_reviews_state_check,
  drop constraint phase4_practitioner_reviews_check1,
  add column registration_id uuid unique references private.doctor_registrations(id) on delete restrict,
  add column qualification_id uuid unique references public.doctor_qualifications(id) on delete restrict,
  add column identity_verified_by uuid references public.profiles(id) on delete restrict,
  add column identity_verified_at timestamptz,
  add column secondary_by uuid references public.profiles(id) on delete restrict,
  add column secondary_at timestamptz,
  add column decision_by uuid references public.profiles(id) on delete restrict,
  add column decision_at timestamptz,
  add column decision_reason text check (length(btrim(decision_reason)) between 1 and 1000),
  add constraint phase4_review_lifecycle_state check (state in ('submitted','under_review','action_required','approved','rejected')),
  add constraint phase4_review_correction_state check ((state = 'action_required') =
    (num_nonnulls(correction_reason,correction_by,correction_at) = 3)),
  add constraint phase4_review_final_state check ((state in ('approved','rejected')) =
    (num_nonnulls(decision_reason,decision_by,decision_at) = 3)),
  add constraint phase4_review_identity_state check ((identity_verified_by is null) = (identity_verified_at is null)),
  add constraint phase4_review_secondary_state check ((secondary_by is null) = (secondary_at is null));
revoke insert (doctor_id,therapist_id,submission_reference) on private.phase4_practitioner_reviews from service_role;

alter table private.audit_log
  add column phase4_revision integer check (phase4_revision >= 0),
  add column phase4_reason text check (length(phase4_reason) <= 1000),
  add column phase4_evidence_reference text check (length(phase4_evidence_reference) <= 180);

alter table public.notifications
  add column phase4_review_id uuid references private.phase4_practitioner_reviews(id) on delete restrict,
  add column phase4_revision integer check (phase4_revision >= 0),
  add constraint phase4_notice_link check ((phase4_review_id is null) = (phase4_revision is null));
create unique index phase4_notice_once_idx
  on public.notifications(phase4_review_id,phase4_revision,notification_type);

create table private.phase4_practice_authorisations (
  id uuid primary key default gen_random_uuid(),
  review_id uuid not null unique references private.phase4_practitioner_reviews(id) on delete restrict,
  scope text not null check (scope in ('doctor_workspace','therapist_workspace')),
  issued_at timestamptz not null default statement_timestamp(),
  expires_on date not null check (isfinite(expires_on)),
  issued_by uuid not null references public.profiles(id) on delete restrict,
  revoked_at timestamptz check (revoked_at >= issued_at),
  check (expires_on >= (issued_at at time zone 'Asia/Kolkata')::date)
);
alter table private.phase4_practice_authorisations enable row level security;
revoke all on private.phase4_practice_authorisations from public, anon, authenticated, service_role;

create function private.phase4_authorisation_active(practitioner_role text, practitioner_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select practitioner_role in ('doctor','therapist') and practitioner_id is not null and not exists (
    select 1 from private.phase4_practitioner_reviews r
    where (case practitioner_role when 'doctor' then r.doctor_id else r.therapist_id end) = practitioner_id
      and not exists (
        select 1 from private.phase4_practice_authorisations a
        where a.review_id = r.id and r.state = 'approved' and a.scope = practitioner_role || '_workspace'
          and a.issued_at <= now() and a.revoked_at is null and a.expires_on >= (now() at time zone 'Asia/Kolkata')::date
      )
  );
$$;

create function private.phase4_notify(review_id uuid, revision integer, recipient uuid, event_name text, message_text text)
returns void language sql volatile security invoker set search_path = '' as $$
  insert into public.notifications (recipient_user_id, notification_type, message, phase4_review_id, phase4_revision)
    values(recipient,'phase4_' || event_name,message_text,review_id,revision)
  on conflict (phase4_review_id, phase4_revision, notification_type) do nothing;
$$;

create function private.phase4_applicant_data(request_id uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'id',coalesce(r.doctor_id,r.therapist_id),'kind',case when r.doctor_id is not null then 'doctor' else 'therapist' end,
    'name',coalesce(d.full_name,p.display_name),'status',r.state,'revision',r.revision,'submittedAt',r.submitted_at,
    'correctionReason',r.correction_reason,'decisionReason',case when r.state = 'rejected' then r.decision_reason end,
    'details',jsonb_build_object('name',coalesce(d.full_name,p.display_name),
      'registrationAuthority',reg.registration_authority,'registrationNumber',reg.registration_number,
      'registrationExpiresOn',reg.expires_on,'registrationEvidenceReference',reg.evidence_object_key,
      'qualification',q.qualification,'institution',q.institution,'qualificationEvidenceReference',q.evidence_reference),
    'authorisation',case when a.id is not null then jsonb_build_object('id',a.id,'scope',a.scope,
      'issuedAt',a.issued_at,'expiresOn',a.expires_on,'active',a.revoked_at is null and
        a.expires_on >= (now() at time zone 'Asia/Kolkata')::date) end,
    'notifications',coalesce((select jsonb_agg(jsonb_build_object('id',n.id,'message',n.message,
      'createdAt',n.created_at,'read',n.read_at is not null) order by n.created_at desc,n.id)
      from (select note.* from public.notifications note where note.phase4_review_id = r.id and note.recipient_user_id = p.id
        order by note.created_at desc,note.id limit 30) n),'[]'::jsonb)
  ))
  from private.phase4_practitioner_reviews r
  left join public.doctor_profiles d on d.id = r.doctor_id
  left join private.phase2_therapist_profiles t on t.id = r.therapist_id
  join public.profiles p on p.id = coalesce(d.user_id,t.user_id)
  left join private.doctor_registrations reg on reg.id = r.registration_id
  left join public.doctor_qualifications q on q.id = r.qualification_id
  left join private.phase4_practice_authorisations a on a.review_id = r.id
  where r.id = request_id;
$$;

create function public.phase4_applicant_status(practitioner_role text)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  actor uuid := private.phase3_store_identity();
  request_id uuid;
begin
  if actor is null then raise exception 'A verified account is required' using errcode = '42501'; end if;
  if practitioner_role is null or practitioner_role not in ('doctor','therapist') then
    raise exception 'Unsupported practitioner application' using errcode = '22023';
  end if;

  select r.id into request_id from private.phase4_practitioner_reviews r
  left join public.doctor_profiles d on d.id = r.doctor_id
  left join private.phase2_therapist_profiles t on t.id = r.therapist_id
  where (case practitioner_role when 'doctor' then d.user_id else t.user_id end) = actor;
  return private.phase4_applicant_data(request_id);
end;
$$;

create function public.phase4_applicant_submit(practitioner_role text, expected_revision integer, details jsonb)
returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare
  actor uuid := private.phase3_store_identity();
  doctor uuid;
  therapist uuid;
  registration uuid;
  qualification_row uuid;
  request_row private.phase4_practitioner_reviews%rowtype;
  field_name text;
  expires date;
  submitted_event text;
begin
  if actor is null then raise exception 'A verified account is required' using errcode = '42501'; end if;
  if practitioner_role is null or practitioner_role not in ('doctor','therapist')
    or jsonb_typeof(details) is distinct from 'object' or octet_length(details::text) > 5000 then
    raise exception 'Invalid application' using errcode = '22023';
  end if;
  foreach field_name in array array['name','registrationAuthority','registrationNumber','registrationExpiresOn',
    'registrationEvidenceReference','qualification','institution','qualificationEvidenceReference'] loop
    if jsonb_typeof(details->field_name) is distinct from 'string'
      or length(btrim(details->>field_name)) not between 1 and
        (case when field_name = 'registrationNumber' then 100 when field_name like '%EvidenceReference' then 180 else 160 end)
    then raise exception 'Complete all credential fields' using errcode = '22023'; end if;
  end loop;
  if (details->>'registrationExpiresOn') !~ '^\d{4}-\d{2}-\d{2}$'
    or not pg_input_is_valid(details->>'registrationExpiresOn','date')
  then raise exception 'Enter a valid credential expiry date' using errcode = '22023'; end if;
  expires := (details->>'registrationExpiresOn')::date;
  if expires < (now() at time zone 'Asia/Kolkata')::date then
    raise exception 'Registration has expired' using errcode = '22023';
  end if;

  insert into public.profiles(id,display_name) values(actor,btrim(details->>'name')) on conflict (id) do nothing;
  perform 1 from public.profiles p where p.id = actor and p.account_status = 'active' for update;
  if not found or private.phase3_store_identity() is distinct from actor then
    raise exception 'A verified account is required' using errcode = '42501';
  end if;

  -- Existing practitioner authority cannot be reset or reassigned by submitting a new application.
  if practitioner_role = 'doctor' then
    insert into public.doctor_profiles(user_id,full_name) values(actor,btrim(details->>'name')) on conflict (user_id) do nothing;
    select d.id into doctor from public.doctor_profiles d where d.user_id = actor and d.account_status = 'active'
      and d.verification_status = 'pending' and d.publication_status = 'draft' for update;
    if doctor is null then raise exception 'A new application is unavailable' using errcode = '42501'; end if;
  else
    insert into private.phase2_therapist_profiles(user_id) values(actor) on conflict (user_id) do nothing;
    select t.id into therapist from private.phase2_therapist_profiles t where t.user_id = actor
      and t.account_status = 'active' and t.verification_status = 'pending' for update;
    if therapist is null then raise exception 'A new application is unavailable' using errcode = '42501'; end if;
  end if;

  select r.* into request_row from private.phase4_practitioner_reviews r
  where (doctor is not null and r.doctor_id = doctor) or (therapist is not null and r.therapist_id = therapist)
  for update;
  if request_row.id is null then
    if expected_revision is not null then raise exception 'Application version changed' using errcode = '40001'; end if;
    insert into private.phase4_practitioner_reviews(doctor_id,therapist_id,submission_reference)
      values(doctor,therapist,gen_random_uuid()::text) returning * into request_row;
    submitted_event := 'application_submitted';
  else
    if request_row.revision is distinct from expected_revision then raise exception 'Application version changed' using errcode = '40001'; end if;
    if request_row.state <> 'action_required' then raise exception 'Application is not open to resubmission' using errcode = '23514'; end if;
    submitted_event := 'application_resubmitted';
  end if;

  if doctor is not null then
    update public.doctor_profiles d set full_name = btrim(details->>'name') where d.id = doctor;
  end if;
  if request_row.registration_id is null then
    insert into private.doctor_registrations(doctor_id,therapist_id,registration_authority,registration_number,expires_on,evidence_object_key)
    values(doctor,therapist,btrim(details->>'registrationAuthority'),btrim(details->>'registrationNumber'),
      expires,btrim(details->>'registrationEvidenceReference')) returning id into registration;
  else
    update private.doctor_registrations r set registration_authority = btrim(details->>'registrationAuthority'),
      registration_number = btrim(details->>'registrationNumber'), expires_on = expires,
      evidence_object_key = btrim(details->>'registrationEvidenceReference'), verified_at = null, verified_by = null
    where r.id = request_row.registration_id and r.doctor_id is not distinct from doctor and r.therapist_id is not distinct from therapist
    returning r.id into registration;
  end if;
  if request_row.qualification_id is null then
    insert into public.doctor_qualifications(doctor_id,therapist_id,qualification,institution,evidence_reference)
      values(doctor,therapist,btrim(details->>'qualification'),btrim(details->>'institution'),btrim(details->>'qualificationEvidenceReference'))
      returning id into qualification_row;
  else
    update public.doctor_qualifications q set qualification = btrim(details->>'qualification'),
      institution = btrim(details->>'institution'), evidence_reference = btrim(details->>'qualificationEvidenceReference'),
      verification_status = 'pending', verified_at = null, verified_by = null
    where q.id = request_row.qualification_id and q.doctor_id is not distinct from doctor and q.therapist_id is not distinct from therapist
    returning q.id into qualification_row;
  end if;
  if registration is null or qualification_row is null then raise exception 'Application credentials are unavailable' using errcode = '23514'; end if;

  update private.phase4_practitioner_reviews r set state = 'submitted', submitted_at = statement_timestamp(),
    revision = r.revision + case when submitted_event = 'application_resubmitted' then 1 else 0 end,
    registration_id = registration, qualification_id = qualification_row, correction_reason = null,
    correction_at = null, correction_by = null, identity_verified_at = null, identity_verified_by = null,
    secondary_at = null, secondary_by = null
  where r.id = request_row.id returning r.* into request_row;

  insert into private.audit_log(actor_user_id,action,entity_type,entity_id,phase4_revision)
    values(actor,'phase4_' || submitted_event,'practitioner_review',request_row.id,request_row.revision);
  perform private.phase4_notify(request_row.id,request_row.revision,actor,submitted_event,
    case when submitted_event = 'application_submitted' then 'Your practitioner application was submitted.'
      else 'Your practitioner application was resubmitted.' end);
  return private.phase4_applicant_data(request_row.id);
end;
$$;

revoke execute on function private.phase4_authorisation_active(text,uuid),
  private.phase4_notify(uuid,integer,uuid,text,text), private.phase4_applicant_data(uuid),
  public.phase4_applicant_status(text), public.phase4_applicant_submit(text,integer,jsonb)
from public, anon, authenticated, service_role;
grant execute on function public.phase4_applicant_status(text), public.phase4_applicant_submit(text,integer,jsonb)
to authenticated;
