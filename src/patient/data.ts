import { supabase } from '../auth/supabase';
import type {
  Appointment, DirectoryEntry, JourneyEntry, MedicalRecord, PatientData, PatientPage, PatientPayment, PatientQuery, Prescription,
} from './types';

export const patientPageSize = 20;

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const unavailable = 'Patient data could not be loaded.';
const appointmentColumns = 'id,appointment_reference,practitioner_snapshot,service_snapshot,clinic_snapshot,scheduled_start_at,status,doctor:doctor_profiles(profile_image_reference,medical_discipline,specialties:doctor_specialisations(is_primary,specialty:specialisations(name))),clinic:clinics(address_line_1,address_line_2,city,state,postal_code,country_code,latitude,longitude,timezone),offering:doctor_services(consultation_mode)';
const encounterColumns = 'encounter:clinical_encounters!inner(patient_id,appointment_id,appointment:appointments(practitioner_snapshot))';
const prescriptionColumns = `id,prescription_reference,issued_at,general_instructions,${encounterColumns}`;
const treatmentColumns = `id,released_at,patient_visible_summary,follow_up_instructions,${encounterColumns}`;
const documentColumns = 'id,appointment_id,encounter_id,document_type,created_at';
const paymentColumns = 'id,appointment_id,amount_minor_units,currency,payment_status,verified_at,refunded_minor_units,created_at,appointment:appointments!inner(patient_id),receipt:receipts(receipt_reference)';

type Response = { data: unknown; error: unknown };
type Client = NonNullable<typeof supabase>;

interface AppointmentRow {
  id: string;
  appointment_reference: string;
  practitioner_snapshot: string;
  service_snapshot: string;
  clinic_snapshot: string;
  scheduled_start_at: string;
  status: string;
  doctor: {
    profile_image_reference: string | null;
    medical_discipline: string | null;
    specialties: { is_primary: boolean; specialty: { name: string } | null }[];
  } | null;
  clinic: {
    address_line_1: string | null;
    address_line_2: string | null;
    city: string | null;
    state: string | null;
    postal_code: string | null;
    country_code: string;
    latitude: number | null;
    longitude: number | null;
    timezone: string;
  } | null;
  offering: { consultation_mode: 'in_person' | 'online' } | null;
}

interface ProfileRow {
  id: string;
  patient_reference: string;
  date_of_birth: string | null;
  account: { display_name: string };
}

type EncounterRow = { appointment_id: string; appointment: { practitioner_snapshot: string } | null };

interface PrescriptionRow {
  id: string;
  prescription_reference: string;
  issued_at: string;
  general_instructions: string | null;
  encounter: EncounterRow;
  items?: {
    id: string;
    medicine_name: string;
    strength: string | null;
    dosage: string;
    frequency: string;
    administration_route: string | null;
    duration: string | null;
    special_instructions: string | null;
  }[];
}

interface TreatmentRow {
  id: string;
  released_at: string;
  patient_visible_summary: string;
  follow_up_instructions: string | null;
  encounter: EncounterRow;
}

interface DocumentRow {
  id: string;
  appointment_id: string | null;
  encounter_id: string | null;
  document_type: string;
  created_at: string;
}

interface PaymentRow {
  id: string;
  appointment_id: string;
  amount_minor_units: number;
  refunded_minor_units: number;
  currency: string;
  payment_status: string;
  created_at: string;
  verified_at: string | null;
  receipt: { receipt_reference: string } | null;
}

interface AppointmentEventRow {
  id: string;
  service_snapshot: string;
  practitioner_snapshot: string;
  confirmed_at: string | null;
  completed_at: string | null;
}

async function read<T>(request: PromiseLike<Response>): Promise<T> {
  const result = await request;
  if (result.error) throw new Error(unavailable);
  return result.data as T;
}

async function exactCount(request: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const result = await request;
  if (result.error || result.count === null) throw new Error(unavailable);
  return result.count;
}

function knownImage(reference: string | null | undefined): string | undefined {
  if (!reference || typeof window === 'undefined') return;
  try {
    const url = new URL(reference, window.location.origin);
    if (url.origin === window.location.origin
      && /^\/(?:assets|images)\//.test(url.pathname)
      && !url.username && !url.password && !url.search && !url.hash) return url.pathname;
  } catch {
    // Storage object references are not browser URLs.
  }
}

function directions(clinic: AppointmentRow['clinic']): string | undefined {
  if (!clinic) return;
  const query = clinic.latitude !== null && clinic.longitude !== null
    ? `${clinic.latitude},${clinic.longitude}`
    : [clinic.address_line_1, clinic.address_line_2, clinic.city, clinic.state, clinic.postal_code, clinic.country_code]
      .filter(Boolean).join(', ');
  if (!clinic.address_line_1 && (clinic.latitude === null || clinic.longitude === null)) return;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}

function toAppointment(row: AppointmentRow): Appointment {
  const specialties = row.doctor?.specialties;
  return {
    id: row.id,
    reference: row.appointment_reference,
    doctor: row.practitioner_snapshot,
    doctorImage: knownImage(row.doctor?.profile_image_reference),
    specialty: specialties?.find(item => item.is_primary)?.specialty?.name
      ?? specialties?.find(item => item.specialty)?.specialty?.name
      ?? row.doctor?.medical_discipline ?? undefined,
    service: row.service_snapshot,
    clinic: row.clinic_snapshot,
    startsAt: row.scheduled_start_at,
    timezone: row.clinic?.timezone,
    status: row.status,
    directionsUrl: row.offering?.consultation_mode === 'in_person' ? directions(row.clinic) : undefined,
  };
}

function toPrescription(row: PrescriptionRow): Prescription {
  return {
    id: row.id,
    appointmentId: row.encounter.appointment_id,
    issuedAt: row.issued_at,
    reference: row.prescription_reference,
    doctor: row.encounter.appointment?.practitioner_snapshot,
    instructions: row.general_instructions,
    items: row.items?.map(item => ({
      id: item.id,
      medicine: [item.medicine_name, item.strength].filter(Boolean).join(' '),
      dosage: item.dosage,
      frequency: item.frequency,
      duration: item.duration,
      instructions: [item.administration_route, item.special_instructions].filter(Boolean).join(' · ') || null,
    })),
  };
}

function toTreatment(row: TreatmentRow): MedicalRecord {
  return {
    id: row.id,
    appointmentId: row.encounter.appointment_id,
    title: 'Treatment summary',
    date: row.released_at,
    summary: row.patient_visible_summary,
    followUp: row.follow_up_instructions,
  };
}

function toDocument(row: DocumentRow, encounterAppointments: Map<string, string>): MedicalRecord {
  return {
    id: row.id,
    appointmentId: row.appointment_id ?? encounterAppointments.get(row.encounter_id ?? ''),
    title: row.document_type,
    date: row.created_at,
  };
}

function toPayment(row: PaymentRow): PatientPayment {
  if (!Number.isSafeInteger(row.amount_minor_units) || !Number.isSafeInteger(row.refunded_minor_units)) {
    throw new Error(unavailable);
  }
  let status = row.payment_status;
  if (row.refunded_minor_units === row.amount_minor_units) status = 'refunded';
  else if (row.refunded_minor_units > 0) status = 'partially_refunded';
  return {
    id: row.id,
    appointmentId: row.appointment_id,
    amount: row.amount_minor_units,
    currency: row.currency,
    status,
    date: row.verified_at ?? row.created_at,
    receiptReference: row.receipt?.receipt_reference,
  };
}

function newest<T extends { id: string; date: string }>(left: T, right: T) {
  return new Date(right.date).getTime() - new Date(left.date).getTime() || left.id.localeCompare(right.id);
}

function directoryTerm(query?: string): string {
  return (query ?? '').normalize('NFKC').slice(0, 100).replace(/[^\p{L}\p{M}\p{N}\s.'’-]/gu, ' ').replace(/\s+/g, ' ').trim();
}

function patientReads(client: Client, patientId: string, signal: AbortSignal) {
  return {
    appointments: (columns = appointmentColumns, count?: { count: 'exact'; head: true }) =>
      client.from('appointments').select(columns, count).eq('patient_id', patientId).abortSignal(signal),
    prescriptions: (columns = prescriptionColumns, count?: { count: 'exact'; head: true }) =>
      client.from('prescriptions').select(columns, count).eq('encounter.patient_id', patientId)
        .eq('publication_status', 'published').abortSignal(signal),
    treatments: (columns = treatmentColumns, count?: { count: 'exact'; head: true }) =>
      client.from('treatment_records').select(columns, count).eq('encounter.patient_id', patientId)
        .eq('release_status', 'released').abortSignal(signal),
    documents: (columns = documentColumns, count?: { count: 'exact'; head: true }) =>
      client.from('medical_documents').select(columns, count).eq('patient_id', patientId)
        .eq('visibility_status', 'released').abortSignal(signal),
    encounters: () => client.from('clinical_encounters').select('id,appointment_id').eq('patient_id', patientId).abortSignal(signal),
    payments: () => client.from('payments').select(paymentColumns).eq('appointment.patient_id', patientId).abortSignal(signal),
  };
}

export async function loadPatientPage(page: PatientPage, userId: string, signal: AbortSignal, query?: PatientQuery): Promise<PatientData> {
  signal.throwIfAborted();
  if (!supabase || !uuid.test(userId)) throw new Error(unavailable);
  const client = supabase;
  const profileRow = await read<ProfileRow | null>(client.from('patient_profiles')
    .select('id,patient_reference,date_of_birth,account:profiles!inner(display_name)')
    .eq('user_id', userId).abortSignal(signal).maybeSingle());
  if (!profileRow) throw new Error('A patient profile is not available for this account.');
  signal.throwIfAborted();

  const profile = {
    name: profileRow.account.display_name,
    patientReference: profileRow.patient_reference,
    dateOfBirth: profileRow.date_of_birth,
  };
  const { appointments, prescriptions, treatments, documents, encounters, payments } = patientReads(client, profileRow.id, signal);
  const selectedId = query?.selectedId && uuid.test(query.selectedId) ? query.selectedId : undefined;
  const offset = !selectedId && query?.offset !== undefined && Number.isSafeInteger(query.offset)
    && query.offset > 0 && query.offset <= Number.MAX_SAFE_INTEGER - patientPageSize ? query.offset : 0;
  const end = offset + patientPageSize - 1;

  switch (page) {
    case 'overview': {
      const now = new Date().toISOString();
      const count = { count: 'exact', head: true } as const;
      const encounterCount = 'id,encounter:clinical_encounters!inner(patient_id)';
      const recentAppointments = 'id,service_snapshot,practitioner_snapshot,confirmed_at,completed_at';
      const [
        upcoming, completed, published, released, documentsCount, nextRows,
        confirmations, completions, releasedTreatments, issuedPrescriptions,
      ] = await Promise.all([
        exactCount(appointments('id', count).eq('status', 'confirmed').gte('scheduled_start_at', now)),
        exactCount(appointments('id', count).eq('status', 'completed')),
        exactCount(prescriptions(encounterCount, count)),
        exactCount(treatments(encounterCount, count)),
        exactCount(documents('id', count)),
        read<AppointmentRow[]>(appointments().eq('status', 'confirmed').gte('scheduled_start_at', now)
          .order('scheduled_start_at').order('id').limit(1)),
        read<AppointmentEventRow[]>(appointments(recentAppointments).not('confirmed_at', 'is', null)
          .order('confirmed_at', { ascending: false }).order('id').limit(5)),
        read<AppointmentEventRow[]>(appointments(recentAppointments).eq('status', 'completed')
          .order('completed_at', { ascending: false }).order('id').limit(5)),
        read<TreatmentRow[]>(treatments().order('released_at', { ascending: false }).order('id').limit(5)),
        read<PrescriptionRow[]>(prescriptions().order('issued_at', { ascending: false }).order('id').limit(5)),
      ]);
      const journey: JourneyEntry[] = [
        ...confirmations.flatMap(row => row.confirmed_at ? [{
          id: `confirmed-${row.id}`,
          appointmentId: row.id,
          title: 'Appointment confirmed',
          description: `${row.service_snapshot} with ${row.practitioner_snapshot}`,
          date: row.confirmed_at,
        }] : []),
        ...completions.flatMap(row => row.completed_at ? [{
          id: `completed-${row.id}`,
          appointmentId: row.id,
          title: 'Appointment completed',
          description: `${row.service_snapshot} with ${row.practitioner_snapshot}`,
          date: row.completed_at,
        }] : []),
        ...releasedTreatments.map(row => ({
          id: `released-${row.id}`,
          appointmentId: row.encounter.appointment_id,
          title: 'Treatment summary released',
          description: 'A treatment summary is available in your medical records.',
          date: row.released_at,
        })),
        ...issuedPrescriptions.map(row => ({
          id: `issued-${row.id}`,
          appointmentId: row.encounter.appointment_id,
          title: 'Prescription issued',
          description: 'A prescription is available in your account.',
          date: row.issued_at,
        })),
      ].sort(newest).slice(0, 5);
      return {
        profile,
        overview: {
          counts: { upcoming, completed, prescriptions: published, records: released + documentsCount },
          next: nextRows[0] ? toAppointment(nextRows[0]) : null,
          journey,
          recentPrescriptions: issuedPrescriptions.slice(0, 3).map(toPrescription),
        },
      };
    }
    case 'appointments': {
      const request = appointments().order('scheduled_start_at', { ascending: false }).order('id');
      if (selectedId) request.eq('id', selectedId);
      const rows = await read<AppointmentRow[]>(request.range(offset, end));
      return { profile, appointments: rows.map(toAppointment) };
    }
    case 'prescriptions': {
      const detailColumns = `${prescriptionColumns},items:prescription_items(id,medicine_name,strength,dosage,frequency,administration_route,duration,special_instructions)`;
      const request = prescriptions(detailColumns).order('issued_at', { ascending: false }).order('id')
        .order('id', { referencedTable: 'items' });
      if (selectedId) request.eq('encounter.appointment_id', selectedId);
      const rows = await read<PrescriptionRow[]>(request.range(offset, end));
      return { profile, prescriptions: rows.map(toPrescription) };
    }
    case 'records': {
      // Both sources are sorted before merging, so a newer record is never skipped at the page boundary.
      if (offset >= 1000) return { profile, records: [] };
      const cutoff = Math.min(end, 999);
      const treatmentRequest = treatments().order('released_at', { ascending: false }).order('id');
      const documentRequest = () => documents().order('created_at', { ascending: false }).order('id').range(0, cutoff);
      if (selectedId) treatmentRequest.eq('encounter.appointment_id', selectedId);
      const [treatmentRows, documentRows, selectedEncounter] = await Promise.all([
        read<TreatmentRow[]>(treatmentRequest.range(0, cutoff)),
        read<DocumentRow[]>(selectedId ? documentRequest().eq('appointment_id', selectedId) : documentRequest()),
        selectedId ? read<{ id: string; appointment_id: string } | null>(
          encounters().eq('appointment_id', selectedId).maybeSingle(),
        ) : null,
      ]);
      if (selectedEncounter) {
        documentRows.push(...await read<DocumentRow[]>(documentRequest().eq('encounter_id', selectedEncounter.id)));
      }
      const ordered = [
        ...treatmentRows.map(row => ({ id: row.id, date: row.released_at, kind: 'treatment' as const, row })),
        ...documentRows.map(row => ({ id: row.id, date: row.created_at, kind: 'document' as const, row })),
      ].sort(newest).slice(offset, end + 1);
      const encounterIds = [...new Set(ordered.flatMap(entry =>
        entry.kind === 'document' && entry.row.encounter_id ? [entry.row.encounter_id] : [],
      ))];
      const linkedEncounters = selectedEncounter ? [selectedEncounter] : encounterIds.length
        ? await read<{ id: string; appointment_id: string }[]>(encounters().in('id', encounterIds).limit(patientPageSize))
        : [];
      const encounterAppointments = new Map(linkedEncounters.map(row => [row.id, row.appointment_id]));
      const records = ordered.map(entry => entry.kind === 'treatment'
        ? toTreatment(entry.row)
        : toDocument(entry.row, encounterAppointments));
      return { profile, records };
    }
    case 'payments': {
      const request = payments().order('created_at', { ascending: false }).order('id');
      if (selectedId) request.eq('appointment_id', selectedId);
      const rows = await read<PaymentRow[]>(request.range(offset, end));
      return { profile, payments: rows.map(toPayment) };
    }
    case 'doctors': {
      const therapyId = query?.therapyId && uuid.test(query.therapyId) ? query.therapyId : undefined;
      const directoryColumns = 'id,full_name,professional_title,biography,medical_discipline';
      const offerLink = 'assignments:doctor_clinics!inner(offerings:doctor_services!inner(service:services!inner(therapy_id)))';
      const request = client.from('doctor_profiles').select(therapyId ? `${directoryColumns},${offerLink}` : directoryColumns)
        .order('full_name').order('id').range(offset, end).abortSignal(signal);
      if (therapyId) request.eq('assignments.offerings.service.therapy_id', therapyId)
        .limit(1, { referencedTable: 'assignments' }).limit(1, { referencedTable: 'assignments.offerings' });
      const search = directoryTerm(query?.search);
      if (search) request.ilike('full_name', `%${search}%`);
      const rows = await read<{
        id: string; full_name: string; professional_title: string | null; biography: string | null; medical_discipline: string | null;
      }[]>(request);
      const directory: DirectoryEntry[] = rows.map(row => ({
        id: row.id,
        name: row.full_name,
        subtitle: row.professional_title ?? row.medical_discipline ?? undefined,
        description: row.biography ?? undefined,
      }));
      return { profile, directory };
    }
    case 'therapies': {
      const request = client.from('therapies').select('id,name,description,category:therapy_categories(name)')
        .order('name').order('id').range(offset, end).abortSignal(signal);
      const search = directoryTerm(query?.search);
      if (search) request.ilike('name', `%${search}%`);
      const rows = await read<{
        id: string; name: string; description: string | null; category: { name: string } | null;
      }[]>(request);
      const directory: DirectoryEntry[] = rows.map(row => ({
        id: row.id,
        name: row.name,
        subtitle: row.category?.name,
        description: row.description ?? undefined,
      }));
      return { profile, directory };
    }
    case 'profile':
    case 'settings':
      return { profile };
  }
}
