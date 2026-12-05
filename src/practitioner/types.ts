export type PractitionerRole = 'doctor' | 'therapist';
export type ProgrammeRole = PractitionerRole | 'patient';
export type ClinicalAction = 'start' | 'save' | 'complete' | 'concern';

export interface Identity {
  name: string;
  verified: boolean;
}

export interface Visit {
  id: string;
  patient: string;
  service: string;
  startsAt: string;
  endsAt: string;
  location?: string;
  status: string;
  programmeId?: string;
  sessionNumber?: number;
  totalSessions?: number;
  referrer?: string;
}

export interface QueueEntry {
  id: string;
  title: string;
  detail?: string;
  href: string;
}

export interface ProgrammeSession {
  id: string;
  number: number;
  status: string;
  startsAt: string;
  endsAt: string;
  summary?: string;
}

export interface Programme {
  id: string;
  title: string;
  status: string;
  patient: string;
  completed: number;
  total: number;
  source?: string;
  referrer?: string;
  therapist?: string;
  instructions?: string;
  recommendation?: { id: string; name: string };
  sessions: ProgrammeSession[];
}

export interface DashboardData {
  identity: Identity;
  counts: { today: number; completedToday: number; patients: number; completed: number; active: number };
  earnings: { amount: number; currency: string } | null;
  next: Visit | null;
  schedule: Visit[];
  queue: QueueEntry[];
  programmes: Programme[];
  rating?: { average: number; count: number };
}

export interface Notice {
  id: string;
  title: string;
  date: string;
  read: boolean;
}

export interface VisitDetail {
  visit: Visit;
  verified: boolean;
  revision: number;
  startedAt?: string;
  completedAt?: string;
  context?: { label: string; value: string }[];
  fields: Record<string, string>;
  programme?: Programme;
  previous?: { number: number; observations?: string; summary?: string }[];
}

export type SaveVisit = (action: ClinicalAction, revision: number, fields: Record<string, string>) => Promise<void>;
