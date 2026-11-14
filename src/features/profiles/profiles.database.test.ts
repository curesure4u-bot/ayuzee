// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { randomUUID } from 'node:crypto';
import { professionalFixture } from '../../../tests/database/professional-fixture.mjs';
import { id } from '../../../tests/database/scoped-fixture.mjs';
const db = new PGlite();
const query = (sql: string, args: unknown[] = []) => db.query<Record<string, unknown>>(sql, args);
async function actor(n: number, role: string, run: () => Promise<unknown>, claim = role, aal = 'aal2') {
  await db.exec(`SET SESSION AUTHORIZATION authenticator; SET ROLE ${role}`);
  try { await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false),set_config('request.jwt.claims',$3,false)", [n ? id(n) : '', claim, JSON.stringify({ aal, role: claim, sub: n ? id(n) : '', session_id: n ? '10000000-0000-4000-8000-' + String(n).padStart(12, '0') : null })]); return await run(); }
  finally { await db.exec("SET SESSION AUTHORIZATION postgres;RESET ROLE;SELECT set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','',false),set_config('request.jwt.claims','',false)"); }
}
const api = (n: number, action: string, payload: Record<string, unknown>, workspace = 'patient') => actor(n, 'authenticated', async () => (await query('SELECT public.professional_portal($1,$2) value', [action, { workspace, ...payload }])).rows[0].value);
const worker = (action: string, payload: Record<string, unknown>) => actor(0, 'service_role', async () => (await query('SELECT public.professional_worker($1,$2) value', [action, payload])).rows[0].value);
const profile = { full_name: 'Synthetic Professional', bio: 'A public biography', city: 'Chennai', public_opt_in: true, category: 'Ayurveda', specialization: 'General', clinic_name: 'Synthetic Clinic', experience_years: 0, fee_paise: 0, languages: ['Tamil'], video_available: true, in_clinic_available: false };
let doc = '', application = '';
let payload: Record<string, unknown>;
beforeAll(async () => { await professionalFixture(db); }, 15000);
afterAll(() => db.close());
describe('local professional approval and profile authority', { concurrent: false }, () => {
  it('starts without a fabricated profile and saves only the current owner', async () => {
    expect(await api(1, 'profile', {})).toEqual({ profile: null });
    expect(await api(1, 'save_profile', { profile, revision: 0 })).toMatchObject({ profile: { full_name: profile.full_name, fee_paise: 0, experience_years: 0, revision: 1 } });
    expect(await api(2, 'profile', {})).toEqual({ profile: null });
    await expect(api(2, 'profile', { user_id: id(1) })).rejects.toMatchObject({ code: '22023' });
  });
  it('rejects privilege injection and stale profile saves', async () => {
    await expect(api(1, 'save_profile', { profile: { ...profile, is_approved: true }, revision: 1 })).rejects.toMatchObject({ code: '22023' });
    await expect(api(1, 'save_profile', { profile, revision: 0 })).rejects.toMatchObject({ code: 'P5601' });
    expect((await query('SELECT count(*) n FROM public.user_roles WHERE user_id=$1 AND role=\'doctor\'', [id(1)])).rows[0].n).toBe(0);
  });
  it('keeps all private tables inaccessible to browsers and service table reads', async () => {
    for (const role of ['anon', 'authenticated', 'service_role']) for (const table of ['profiles', 'applications', 'documents', 'review_grants', 'decisions']) await expect(actor(1, role, () => query('SELECT * FROM ayuzee_identity.' + table))).rejects.toMatchObject({ code: '42501' });
  });
  it('accepts a trusted receipt, not a forged client document or another owner’s receipt', async () => {
    const receipt = await worker('document', { user_id: id(1), session_id: '10000000-0000-4000-8000-000000000001', object_path: id(1) + '/' + randomUUID(), sha256: 'a'.repeat(64), mime: 'application/pdf', bytes: 1024 }) as { id: string }; doc = receipt.id;
    payload = { category: 'doctor', full_name: profile.full_name, credential_reference: 'SYNTHETIC-REG', issuer: 'Synthetic council', qualification: 'Synthetic degree', document_id: doc, request_key: randomUUID(), revision: 0 };
    await expect(api(2, 'submit', payload)).rejects.toMatchObject({ code: '42501' });
    await expect(api(1, 'submit', { ...payload, document_id: randomUUID() })).rejects.toMatchObject({ code: '42501' });
    await expect(api(1, 'submit', { ...payload, role: 'super_admin' })).rejects.toMatchObject({ code: '22023' });
  });
  it('persists a pending application without granting professional access', async () => {
    const result = await api(1, 'submit', payload) as { application: { id: string } }; application = result.application.id;
    expect(result).toMatchObject({ application: { status: 'submitted', revision: 1 } });
    expect(await api(1, 'submit', payload)).toEqual(result);
    await expect(api(1, 'submit', { ...payload, qualification: 'Changed replay' })).rejects.toMatchObject({ code: 'P5602' });
    expect((await query("SELECT count(*) n FROM public.user_roles WHERE user_id=$1 AND role='doctor'", [id(1)])).rows[0].n).toBe(0);
    expect(await actor(0, 'anon', () => query('SELECT * FROM public.doctors_public'))).toMatchObject({ rows: [] });
  });
  it('does not treat a broad admin or a reviewer title alone as approval authority', async () => {
    await expect(api(5, 'queue', { category: 'doctor', page: 1 }, 'admin')).rejects.toMatchObject({ code: '42501' });
    await expect(api(11, 'queue', { category: 'doctor', page: 1 }, 'doctor_admin')).rejects.toMatchObject({ code: '42501' });
    await worker('delegate', { user_id: id(11), category: 'doctor', workspace: 'doctor_admin', expires_at: '2099-01-01T00:00:00Z', active: true });
    expect(await api(11, 'queue', { category: 'doctor', page: 1 }, 'doctor_admin')).toMatchObject({ applications: [{ id: application, status: 'submitted' }] });
    await expect(api(11, 'queue', { category: 'manufacturer', page: 1 }, 'doctor_admin')).rejects.toMatchObject({ code: '42501' });
  });
  it('requires a second factor and limits document bytes to the owner or current delegated reviewer', async () => {
    const access = (n: number, workspace: string, aal = 'aal2') => worker('authorize_document', { id: doc, user_id: id(n), session_id: '10000000-0000-4000-8000-' + String(n).padStart(12, '0'), workspace, aal });
    expect(await access(1, 'patient', 'aal1')).toMatchObject({ mime: 'application/pdf', bytes: 1024 });
    await expect(access(2, 'patient')).rejects.toMatchObject({ code: '42501' });
    await expect(access(5, 'admin')).rejects.toMatchObject({ code: '42501' });
    await expect(access(11, 'doctor_admin', 'aal1')).rejects.toMatchObject({ code: '42501' });
    expect(await access(11, 'doctor_admin')).toMatchObject({ mime: 'application/pdf' });
    await expect(actor(11, 'authenticated', () => query('SELECT public.professional_portal($1,$2)', ['queue', { workspace: 'doctor_admin', category: 'doctor', page: 1 }]), 'authenticated', 'aal1')).rejects.toMatchObject({ code: '42501' });
    await expect(actor(1, 'authenticated', () => query('SELECT public.professional_worker($1,$2)', ['authorize_document', { id: doc, user_id: id(1) }]))).rejects.toMatchObject({ code: '42501' });
  });
  it('requires explicit reviewed evidence and a reason', async () => {
    const decision = { id: application, revision: 1, outcome: 'approve', reason: 'Synthetic registry checked for test only', registry_checked: false };
    await expect(api(11, 'decide', decision, 'doctor_admin')).rejects.toMatchObject({ code: '22023' });
    await expect(api(11, 'decide', { ...decision, registry_checked: true, reason: 'yes' }, 'doctor_admin')).rejects.toMatchObject({ code: '22023' });
    expect(await api(11, 'decide', { ...decision, registry_checked: true }, 'doctor_admin')).toMatchObject({ application: { status: 'approval_pending', revision: 2 } });
  });
  it('keeps role activation behind a real trusted service and applies once', async () => {
    await expect(actor(1, 'authenticated', () => query('SELECT public.professional_worker($1,$2)', ['apply', { id: application }]))).rejects.toMatchObject({ code: '42501' });
    expect(await worker('apply', { id: application })).toEqual({ applied: true });
    expect(await worker('apply', { id: application })).toEqual({ applied: true });
    expect((await query("SELECT count(*) n FROM public.user_roles WHERE user_id=$1 AND role='doctor'", [id(1)])).rows[0].n).toBe(1);
    expect(await api(1, 'applications', {}, 'doctor')).toMatchObject({ applications: [{ status: 'approved' }] });
  });
  it('exposes approved opt-in public fields without credentials or identity records', async () => {
    const r = await actor(0, 'anon', () => query('SELECT * FROM public.doctors_public')) as { rows: Record<string, unknown>[] };
    expect(r.rows).toHaveLength(1); expect(r.rows[0]).toMatchObject({ full_name: profile.full_name, is_approved: true, is_verified: true, consultation_fee: '0.00000000000000000000' });
    expect(JSON.stringify(r)).not.toMatch(/credential_reference|document_id|user_id|object_path|issuer|SYNTHETIC-REG/);
  });
  it('hides a suspended practitioner immediately and then revokes the managed role', async () => {
    expect(await api(11, 'decide', { id: application, revision: 3, outcome: 'suspend', reason: 'Synthetic suspension test reason', registry_checked: false }, 'doctor_admin')).toMatchObject({ application: { status: 'suspended' } });
    expect(await actor(0, 'anon', () => query('SELECT * FROM public.doctors_public'))).toMatchObject({ rows: [] });
    await worker('apply', { id: application });
    expect((await query("SELECT count(*) n FROM public.user_roles WHERE user_id=$1 AND role='doctor'", [id(1)])).rows[0].n).toBe(0);
  });
  it('preserves unmanaged historical professional grants rather than silently deleting them', async () => {
    const uploaded = await worker('document', { user_id: id(4), session_id: '10000000-0000-4000-8000-000000000004', object_path: id(4) + '/' + randomUUID(), sha256: 'b'.repeat(64), mime: 'application/pdf', bytes: 100 }) as { id: string };
    const submitted = await api(4, 'submit', { ...payload, document_id: uploaded.id, request_key: randomUUID() }, 'doctor') as { application: { id: string } };
    const applicationId = submitted.application.id;
    await api(11, 'decide', { id: applicationId, revision: 1, outcome: 'approve', registry_checked: true, reason: 'Synthetic historical reconciliation case' }, 'doctor_admin');
    await expect(worker('apply', { id: applicationId })).rejects.toMatchObject({ code: 'P5603' });
    await api(11, 'decide', { id: applicationId, revision: 2, outcome: 'suspend', registry_checked: false, reason: 'Synthetic historical suspension case' }, 'doctor_admin');
    await worker('apply', { id: applicationId });
    expect((await query("SELECT count(*) n FROM public.user_roles WHERE user_id=$1 AND role='doctor'", [id(4)])).rows[0].n).toBe(1);
  });
  it('rejects inactive reviewers, old decisions, deleted and signed-out actors', async () => {
    await worker('delegate', { user_id: id(11), category: 'doctor', workspace: 'doctor_admin', expires_at: '2000-01-01T00:00:00Z', active: true });
    await expect(api(11, 'queue', { category: 'doctor', page: 1 }, 'doctor_admin')).rejects.toMatchObject({ code: '42501' });
    await expect(worker('authorize_document', { id: doc, user_id: id(11), session_id: '10000000-0000-4000-8000-000000000011', workspace: 'doctor_admin', aal: 'aal2' })).rejects.toMatchObject({ code: '42501' });
    await expect(api(1, 'profile', {}, 'super_admin')).rejects.toMatchObject({ code: '42501' });
    await query("UPDATE auth.sessions SET not_after=clock_timestamp()-interval '1 minute' WHERE user_id=$1", [id(1)]);
    await expect(api(1, 'profile', {})).rejects.toMatchObject({ code: '42501' });
  });
});
