# Ayuzee V2 database

The dedicated development database is [Ayuzee V2](https://supabase.com/dashboard/project/abodohnwfcfpduvnighr) in Mumbai. The V2 browser client pins this project’s origin and uses its publishable key.

`migrations/` matches the nine versions recorded in the hosted V2 project as of 5 December 2026, including the admin foundation and Store gateway. `candidates/` holds the test payment reservation, practitioner lifecycle and consultation pricing drafts for separate review. The pricing draft depends on the lifecycle draft. `cutover/` holds the later Store permissions change and requires hosted admin acceptance. Keep V1 schema and records outside the staging rollout.

## Relationships

```mermaid
erDiagram
  PATIENT_PROFILE ||--o{ APPOINTMENT : books
  DOCTOR_PROFILE ||--o{ APPOINTMENT : provides
  DOCTOR_SERVICE ||--o{ APPOINTMENT : supplies
  APPOINTMENT ||--o| CLINICAL_ENCOUNTER : records
  APPOINTMENT ||--o{ PAYMENT : has
  CLINICAL_ENCOUNTER ||--o{ PRESCRIPTION : contains
  CLINICAL_ENCOUNTER ||--o{ TREATMENT_RECORD : contains
  PRESCRIPTION ||--o{ PRESCRIPTION_ITEM : lists
  PAYMENT ||--o{ REFUND : has
  APPOINTMENT ||--o| DOCTOR_REVIEW : receives
```

| Area | Tables | Access and integrity |
| --- | --- | --- |
| Identity | `profiles`, `patient_profiles`, `private.account_roles` | Account links use Supabase Auth UUIDs. The zero-argument `account_effective_roles()` projects allowlisted grants for the current live session. A trusted operator provisions profiles and grants. |
| Directory | `doctor_profiles`, `doctor_qualifications`, `specialisations`, `doctor_specialisations`, `doctor_languages`, `clinics`, `doctor_clinics`, `therapy_categories`, `therapies`, `services`, `doctor_services`, `private.doctor_registrations` | Public queries use approved rows and explicit public columns. Specialty and language links are many-to-many. The same service can have separate clinic offers, fees, and durations. Doctor account IDs and registration evidence stay private. |
| Scheduling | `private.doctor_availability_rules`, `private.doctor_availability_exceptions`, `appointments`, `appointment_intake`, `appointment_status_history` | A hold and its confirmed booking share the same row and reference. The trusted insert validates a bookable offer, price, duration and availability and captures the names at booking. Time ranges are absolute and half-open. GiST exclusion constraints reject overlapping doctor and patient bookings, including across clinics. |
| Care | `clinical_encounters`, `treatment_records`, `private.treatment_record_notes`, `prescriptions`, `prescription_items`, `medical_documents` | Composite links keep patient and doctor identities consistent with the original appointment. A patient sees released records. The assigned, verified doctor can read care records and private notes through the appropriate trusted integration. Document rows hold opaque object references. |
| Billing | `payments`, `payment_events`, `refunds`, `receipts` | Integer minor units and currency match the original booking. Multiple attempts can exist, with one verified settlement. Unique provider IDs and refund caps protect retries. Provider IDs, events and storage references are excluded from the patient response. |
| Reviews and operations | `doctor_reviews`, `notifications`, `private.consent_records`, `private.audit_log` | Reviews reference a completed visit. Raw patient-linked reviews stay out of public directory queries. Notifications are recipient-scoped. Consent and audit records are trusted-backend resources. |

## Account setup and workflow boundaries

Create synthetic sign-in identities through Supabase Auth. Their email must be confirmed. Provision a matching `public.profiles` row and a grant in `private.account_roles` using the V2 dashboard or trusted backend. Add a matching `public.patient_profiles` row for a patient and a verified linked `public.doctor_profiles` row for a doctor. The existing UI requires verified TOTP for administrator workspaces. An account with zero grants receives an empty workspace list.

Treat the browser’s workspace choice as navigation. The database checks access from the live Auth session and current role grants. New browser booking and clinical writes need purpose-built backend commands that verify the acting account before using server credentials.

The booking service should expire overdue holds using the service-only `expire_appointment_holds()` operation before reserving. It must bind an idempotency key to the original request, translate exclusion violations into a stale-slot response, and finalize trusted gateway verification and booking confirmation in the same transaction. Availability edits and the reservation command should coordinate on the practitioner; rules are interpreted in the clinic time zone. Night shifts use consecutive rules split at midnight, or explicit absolute-time availability. Payment callbacks, scheduled hold cleanup, protected file buckets and signed downloads are later integration work. Keep the database free of real patient data until those workflows and access controls have passed staging acceptance.

## Verification

The versioned migration and rollback-only test are under `migrations/` and `tests/foundation.sql`. Run the test in the V2 project as the migration owner so it can create synthetic Auth identities, switch database roles and roll back. It checks public catalogue visibility, patient and doctor isolation, revoked sessions, staff role projection, cross-clinic overlap, account link immutability and paid confirmation. External payment providers and browser sign-in require separate integration checks.
