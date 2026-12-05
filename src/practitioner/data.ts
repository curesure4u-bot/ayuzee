import { supabase } from '../auth/supabase';
import type { ClinicalAction, DashboardData, Notice, PractitionerRole, Programme, ProgrammeRole, Visit, VisitDetail } from './types';

export const clinicalId = /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i;

function client() {
  if (!supabase) throw new Error('The V2 workspace connection is unavailable.');
  return supabase;
}

async function rpc<T>(name: string, args: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> {
  const request = client().rpc(name, args);
  const { data, error } = await request.abortSignal(signal ? AbortSignal.any([signal, AbortSignal.timeout(15000)]) : AbortSignal.timeout(15000));
  if (error) {
    if (error.code === '40001') throw new Error('This record changed. Reopen it before saving again.');
    if (error.code === '23P01') throw new Error('That time overlaps another scheduled visit.');
    if (error.code === '42501') throw new Error('This action is unavailable to your account.');
    if (error.code === '22023' || error.code === '23514') throw new Error('Check the required fields and the current record status.');
    throw new Error('The workspace request could not be completed. Try again.');
  }
  return data as T;
}

export function readDashboard(role: PractitionerRole, signal: AbortSignal): Promise<DashboardData | null> {
  return rpc(role === 'doctor' ? 'phase2_doctor_dashboard' : 'phase2_therapy_dashboard', {}, signal);
}

export function readSchedule(role: PractitionerRole, signal: AbortSignal): Promise<Visit[]> {
  return rpc(role === 'doctor' ? 'phase2_doctor_schedule' : 'phase2_therapy_schedule', {}, signal);
}

export function readDoctorPatients(signal: AbortSignal): Promise<{ id: string; name: string }[]> {
  return rpc('phase2_doctor_patients', {}, signal);
}

export function readVisit(role: PractitionerRole, id: string, signal: AbortSignal): Promise<VisitDetail | null> {
  if (!clinicalId.test(id)) return Promise.resolve(null);
  return role === 'doctor'
    ? rpc('phase2_doctor_visit', { appointment_id: id }, signal)
    : rpc('phase2_therapy_visit', { session_id: id }, signal);
}

export function writeVisit(role: PractitionerRole, id: string, action: ClinicalAction, revision: number, fields: Record<string, string>) {
  return role === 'doctor'
    ? rpc<void>('phase2_doctor_write', { appointment_id: id, action, revision, fields })
    : rpc<void>('phase2_therapy_write', { session_id: id, action_name: action, expected_revision: revision, details: fields });
}

export function readProgrammes(role: ProgrammeRole, signal: AbortSignal, id?: string,
  status?: 'awaiting_selection' | 'referred' | 'active' | 'completed'): Promise<Programme[]> {
  if (id && !clinicalId.test(id)) return Promise.resolve([]);
  return rpc('phase2_programmes', { role_name: role, ...(id ? { programme_id: id } : {}), ...(status ? { status_name: status } : {}) }, signal);
}

export function programmeAction(role: ProgrammeRole, action: 'create' | 'select' | 'accept' | 'schedule', entity: string, details: Record<string, unknown> = {}) {
  return rpc<string>('phase2_programme_write', { role_name: role, action_name: action, entity, details });
}

export function readCandidates(signal: AbortSignal): Promise<{ id: string; name: string; specialty?: string }[]> {
  return rpc('phase2_therapist_candidates', {}, signal);
}

export function readReports(id: string, signal: AbortSignal): Promise<{
  id: string; number: number; performed: string; observations: string; response: string; concern: string;
}[]> {
  if (!clinicalId.test(id)) return Promise.resolve([]);
  return rpc('phase2_therapy_reports', { programme_id: id }, signal);
}

export async function readNotices(userId: string, signal: AbortSignal): Promise<Notice[]> {
  const { data, error } = await client().from('notifications').select('id,message,created_at,read_at')
    .eq('recipient_user_id', userId).order('created_at', { ascending: false }).limit(40)
    .abortSignal(AbortSignal.any([signal, AbortSignal.timeout(12000)]));
  if (error) throw new Error('Notifications could not be loaded.');
  return (data ?? []).map(item => ({ id: item.id, title: item.message, date: item.created_at, read: !!item.read_at }));
}

export function markNotice(id: string) {
  return rpc<void>('phase2_mark_notice', { notice_id: id });
}
