export type PatientPage = 'overview' | 'doctors' | 'therapies' | 'appointments' | 'prescriptions' | 'records' | 'payments' | 'profile' | 'settings';

export interface PatientProfile {
  name: string;
  patientReference: string;
  dateOfBirth: string | null;
}

export interface Appointment {
  id: string;
  reference: string;
  doctor: string;
  doctorImage?: string;
  specialty?: string;
  service: string;
  clinic: string;
  startsAt: string;
  timezone?: string;
  status: string;
  directionsUrl?: string;
}

export interface PrescriptionItem {
  id: string;
  medicine: string;
  dosage: string | null;
  frequency: string | null;
  duration: string | null;
  instructions: string | null;
}

export interface Prescription {
  id: string;
  appointmentId: string;
  issuedAt: string;
  reference: string;
  doctor?: string;
  instructions?: string | null;
  items?: PrescriptionItem[];
}

export interface JourneyEntry {
  id: string;
  appointmentId: string;
  title: string;
  description: string;
  date: string;
}

export interface PatientOverviewData {
  counts: { upcoming: number; completed: number; prescriptions: number; records: number };
  next: Appointment | null;
  journey: JourneyEntry[];
  recentPrescriptions: Prescription[];
}

export interface MedicalRecord {
  id: string;
  appointmentId?: string;
  title: string;
  date: string;
  summary?: string;
  followUp?: string | null;
}

export interface PatientPayment {
  id: string;
  appointmentId: string;
  amount: number;
  currency: string;
  status: string;
  date: string;
  receiptReference?: string;
}

export interface DirectoryEntry {
  id: string;
  name: string;
  subtitle?: string;
  description?: string;
}

export interface PatientData {
  profile: PatientProfile;
  overview?: PatientOverviewData;
  appointments?: Appointment[];
  prescriptions?: Prescription[];
  records?: MedicalRecord[];
  payments?: PatientPayment[];
  directory?: DirectoryEntry[];
}

export interface PatientQuery {
  search?: string;
  selectedId?: string;
  offset?: number;
  therapyId?: string;
}
