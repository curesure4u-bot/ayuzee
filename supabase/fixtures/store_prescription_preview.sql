-- Opt-in synthetic prescription preview for the dedicated Ayuzee V2 development project.
-- This links the existing V2-SAMPLE-14 SKU to one test patient's prescription item for discoverability.
-- It neither approves dispensing nor enables checkout. Run separately from migrations.
begin;

do $$
declare
  patient_user constant uuid := 'e28ee259-8b76-4513-9688-c3a8a5fec1ff';
  doctor_user constant uuid := '4cc873b8-ae04-4a2c-b607-192187e0de24';
  sample_variant constant uuid := '31400000-0000-4000-8000-000000000014';
  fixture_clinic constant uuid := '31410000-0000-4000-8000-000000000001';
  fixture_service constant uuid := '31410000-0000-4000-8000-000000000002';
  fixture_offer constant uuid := '31410000-0000-4000-8000-000000000003';
  fixture_visit constant uuid := '31410000-0000-4000-8000-000000000004';
  fixture_encounter constant uuid := '31410000-0000-4000-8000-000000000005';
  fixture_rx constant uuid := '31410000-0000-4000-8000-000000000006';
  fixture_item constant uuid := '31410000-0000-4000-8000-000000000007';
  fixture_availability constant uuid := '31410000-0000-4000-8000-000000000008';
  fixture_booking_key constant uuid := '31410000-0000-4000-8000-000000000009';
  patient_profile uuid;
  doctor_profile uuid;
  doctor_publication text;
  medicine text;
  slot_start timestamptz;
  slot_end timestamptz;
  visit_confirmed timestamptz;
  visit_completed timestamptz;
begin
  perform pg_advisory_xact_lock(403235, 514);

  select patient.id into patient_profile
  from auth.users u
  join public.profiles account on account.id = u.id and account.account_status = 'active'
  join public.patient_profiles patient on patient.user_id = u.id
  where u.id = patient_user and u.email = 'store.patient.e1fae7@example.com'
    and u.email_confirmed_at is not null and u.deleted_at is null and not u.is_anonymous
    and (u.banned_until is null or u.banned_until <= now())
    and (select count(*) = 1 and bool_and(grant_row.role = 'patient') from private.account_roles grant_row
      where grant_row.user_id = u.id and grant_row.revoked_at is null);
  if patient_profile is null then
    raise exception 'The active V2 synthetic patient account and its sole patient grant are required';
  end if;

  select doctor.id, doctor.publication_status into doctor_profile, doctor_publication
  from public.doctor_profiles doctor
  join public.profiles account on account.id = doctor.user_id and account.account_status = 'active'
  where doctor.user_id = doctor_user and account.display_name = 'Ayuzee V2 Test Doctor'
    and doctor.verification_status = 'verified' and doctor.account_status = 'active'
    and exists (select 1 from private.account_roles grant_row where grant_row.user_id = doctor_user
      and grant_row.role = 'doctor' and grant_row.revoked_at is null)
  for update of doctor;
  if doctor_profile is null then
    raise exception 'The verified V2 synthetic doctor fixture is required';
  end if;

  select product.name into medicine from private.phase3_store_variants v
  join private.phase3_store_products product on product.id = v.product_id
  where v.id = sample_variant and v.sku = 'V2-SAMPLE-14' and v.active
    and product.slug = 'sample-botanical-formulation' and product.brand = 'V2 preview'
    and product.manufacturer = 'Synthetic manufacturer' and product.purchase_eligibility = 'prescription_required'
    and product.review_status = 'approved' and product.publication_status = 'published';
  if medicine is null then
    raise exception 'Apply the synthetic V2 store catalogue before adding this prescription preview';
  end if;

  if exists (select 1 from public.appointments where id = fixture_visit) then
    if not exists (
      select 1 from public.appointments a
      join public.clinical_encounters encounter on encounter.appointment_id = a.id
      join public.prescriptions rx on rx.encounter_id = encounter.id
      join public.prescription_items item on item.prescription_id = rx.id
      join private.phase3_store_prescription_links link on link.prescription_item_id = item.id
      where a.id = fixture_visit and a.patient_id = patient_profile and a.doctor_id = doctor_profile
        and a.service_offering_id = fixture_offer and a.status = 'completed'
        and encounter.id = fixture_encounter and encounter.encounter_status = 'completed'
        and rx.id = fixture_rx and rx.publication_status = 'published'
        and item.id = fixture_item and link.variant_id = sample_variant and link.revoked_at is null
    ) then
      raise exception 'Existing V2 preview visit conflicts with the expected synthetic fixture';
    end if;
    return;
  end if;

  -- Satisfy regular booking checks for the synthetic visit, using no paid appointment or payment fixture.
  -- Temporary publication and availability are never committed.
  if doctor_publication <> 'published' then
    update public.doctor_profiles set publication_status = 'published' where id = doctor_profile;
  end if;
  insert into public.clinics(id, clinic_name, city, timezone, status)
    values(fixture_clinic, 'V2 synthetic prescription clinic', 'V2 preview', 'Asia/Kolkata', 'active');
  insert into public.doctor_clinics(doctor_id, clinic_id, status) values(doctor_profile, fixture_clinic, 'active');
  insert into public.services(id, service_name, service_type, status)
    values(fixture_service, 'V2 synthetic prescription visit', 'consultation', 'active');
  insert into public.doctor_services(id, doctor_id, clinic_id, service_id, duration_minutes, fee_minor_units, currency,
    consultation_mode, is_bookable, status)
    values(fixture_offer, doctor_profile, fixture_clinic, fixture_service, 30, 0, 'INR', 'online', true, 'active');

  slot_start := clock_timestamp() + interval '4 minutes';
  slot_end := slot_start + interval '30 minutes';
  insert into private.doctor_availability_exceptions(id, doctor_id, clinic_id, start_at, end_at, exception_type)
    values(fixture_availability, doctor_profile, fixture_clinic, slot_start, slot_end, 'extra_availability');

  insert into public.appointments(id, patient_id, doctor_id, clinic_id, service_offering_id,
    scheduled_start_at, scheduled_end_at, hold_expires_at, idempotency_key, booking_origin, agreed_fee_minor_units, currency)
    values(fixture_visit, patient_profile, doctor_profile, fixture_clinic, fixture_offer,
      slot_start, slot_end, slot_start - interval '1 minute', fixture_booking_key, 'staff', 0, 'INR');

  update public.appointments set status = 'confirmed' where id = fixture_visit returning confirmed_at into visit_confirmed;
  update public.appointments set status = 'in_progress' where id = fixture_visit;
  update public.appointments set status = 'completed' where id = fixture_visit returning completed_at into visit_completed;

  insert into public.clinical_encounters(id, appointment_id, patient_id, practitioner_id, encounter_status, started_at, completed_at)
    values(fixture_encounter, fixture_visit, patient_profile, doctor_profile, 'completed', visit_confirmed, visit_completed);
  insert into public.prescriptions(id, prescription_reference, encounter_id, prescribing_practitioner_id, general_instructions)
    values(fixture_rx, 'V2-STORE-RX-PREVIEW-01', fixture_encounter, doctor_profile, 'Synthetic preview only. Do not dispense or use.');
  insert into public.prescription_items(id, prescription_id, medicine_name, dosage, frequency)
    values(fixture_item, fixture_rx, medicine, 'Synthetic preview only', 'Synthetic preview only');
  update public.prescriptions set publication_status = 'published', issued_at = clock_timestamp() where id = fixture_rx;
  insert into private.phase3_store_prescription_links(prescription_item_id, variant_id, reviewed_by)
    values(fixture_item, sample_variant, doctor_user);

  delete from private.doctor_availability_exceptions where id = fixture_availability;
  update public.doctor_services set is_bookable = false, status = 'inactive' where id = fixture_offer;
  update public.services set status = 'inactive' where id = fixture_service;
  update public.doctor_clinics set status = 'inactive' where doctor_id = doctor_profile and clinic_id = fixture_clinic;
  update public.clinics set status = 'inactive' where id = fixture_clinic;
  if doctor_publication <> 'published' then
    update public.doctor_profiles set publication_status = doctor_publication where id = doctor_profile;
  end if;
end;
$$;

commit;
