import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readFile, writeFile } from 'node:fs/promises';
import { createHash, createHmac, randomUUID, randomBytes } from 'node:crypto';
import { localSQL, localConfig, localClient } from './localSupabase.mjs';
import { createDocumentHandler, createDocumentDownloadHandler, type DocumentReceipt } from '../../supabase/review-candidates/professional-service/documents';
import { documentAuthenticator } from '../../supabase/review-candidates/professional-service/auth';
import { createMfaSource } from '../../src/features/accounts/mfa';
import { createProfileSource } from '../../src/features/profiles/gateway';
const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'";
const users: string[] = [], passed: string[] = [], objects: string[] = [];
const fingerprints: Record<string, string> = {};
const bucket = 'ayuzee-professional-local';
let bucketCreated = false, application = '', document = '', reviewerFactor = '';
let admin: ReturnType<typeof localClient>, owner: ReturnType<typeof localClient>, foreign: ReturnType<typeof localClient>, reviewer: ReturnType<typeof localClient>;
let ownerToken = '', reviewerToken = '';
const worker = async (action: string, payload: Record<string, unknown>) => { const r = await admin.rpc('professional_worker', { p_action: action, p_payload: payload }); if (r.error) throw r.error; return r.data; };
const authority = (action: string, payload: Record<string, unknown>) => admin.rpc('account_authority_worker', { p_action: action, p_payload: { reason: 'Synthetic native permission test', ...payload } });
const api = (client: ReturnType<typeof localClient>, workspace: string) => createProfileSource(async (action, payload) => client.rpc('professional_portal', { p_action: action, p_payload: payload }), workspace);
function totp(secret: string): string {
  let bits = ''; for (const c of secret.replace(/=+$/, '')) bits += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c).toString(2).padStart(5, '0');
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map(part => parseInt(part, 2)));
  const time = Buffer.alloc(8); time.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000)));
  const mac = createHmac('sha1', key).update(time).digest(), offset = mac[mac.length - 1] & 15;
  return String((mac.readUInt32BE(offset) & 0x7fffffff) % 1000000).padStart(6, '0');
}
beforeAll(async () => {
  const identity = await readFile('supabase/review-candidates/phase1-professional-access.sql', 'utf8'), scope = await readFile('supabase/review-candidates/phase1-operation-authority.sql', 'utf8');
  fingerprints.identity = createHash('sha256').update(identity).digest('hex'); fingerprints.authority = createHash('sha256').update(scope).digest('hex');
  if (localSQL("SELECT to_regclass('local_verification.professional_install') IS NOT NULL") === 't') {
    for (const [name, fingerprint] of Object.entries(fingerprints)) expect(localSQL(`SELECT fingerprint FROM local_verification.professional_install WHERE name=${quote(name)}`)).toBe(fingerprint);
  } else {
    expect(localSQL("SELECT to_regnamespace('ayuzee_identity') IS NULL AND to_regnamespace('ayuzee_authority') IS NULL AND to_regclass('public.doctors_public') IS NULL")).toBe('t');
    localSQL('BEGIN;' + [identity, scope].map(sql => sql.replace(/^BEGIN;\s*$/m, '').replace(/^COMMIT;\s*$/m, '')).join('\n') + `CREATE TABLE local_verification.professional_install(name text PRIMARY KEY,fingerprint text NOT NULL);INSERT INTO local_verification.professional_install VALUES('identity',${quote(fingerprints.identity)}),('authority',${quote(fingerprints.authority)});NOTIFY pgrst,'reload schema';COMMIT;`);
  }
  const lifecycle = await readFile('supabase/review-candidates/phase1-scoped-authority-lifecycle.sql', 'utf8');
  fingerprints.lifecycle = createHash('sha256').update(lifecycle).digest('hex');
  const installedLifecycle = localSQL("SELECT fingerprint FROM local_verification.professional_install WHERE name='lifecycle'");
  if (installedLifecycle) expect(installedLifecycle).toBe(fingerprints.lifecycle);
  else {
    expect(localSQL("SELECT to_regclass('ayuzee_authority.credential_checks') IS NULL")).toBe('t');
    localSQL('BEGIN;' + lifecycle.replace(/^BEGIN;\s*$/m, '').replace(/^COMMIT;\s*$/m, '') + `INSERT INTO local_verification.professional_install VALUES('lifecycle',${quote(fingerprints.lifecycle)});COMMIT;`);
  }
  const config = localConfig(); admin = localClient(config, { service: true }); owner = localClient(config); foreign = localClient(config); reviewer = localClient(config);
  for (const client of [owner, foreign, reviewer]) {
    const email = 'professional-' + randomUUID() + '@example.invalid', password = randomBytes(24).toString('base64url');
    const result = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: 'Synthetic Professional' } }); expect(result.error).toBeNull(); users.push(result.data.user.id);
    const login = await client.auth.signInWithPassword({ email, password }); expect(login.error).toBeNull();
  }
  localSQL(`INSERT INTO public.user_roles(user_id,role) VALUES(${quote(users[2])},'doctor_admin') ON CONFLICT(user_id,role) DO NOTHING`);
  const { data: existing } = await admin.storage.getBucket(bucket); if (!existing) { expect((await admin.storage.createBucket(bucket, { public: false, fileSizeLimit: 5242880, allowedMimeTypes: ['application/pdf', 'image/png', 'image/jpeg'] })).error).toBeNull(); bucketCreated = true; } else expect(existing.public).toBe(false);
  ownerToken = (await owner.auth.getSession()).data.session!.access_token;
});
afterAll(async () => {
  if (admin) {
    if (objects.length) expect((await admin.storage.from(bucket).remove(objects)).error).toBeNull();
    if (bucketCreated) expect((await admin.storage.deleteBucket(bucket)).error).toBeNull();
    if (users.length) {
      const own = 'ANY(ARRAY[' + users.map(quote).join(',') + ']::uuid[])';
      // Only this run's synthetic identities and their dependent candidate records.
      localSQL(`BEGIN;DELETE FROM ayuzee_identity.document_access WHERE actor_id=${own} OR document_id IN(SELECT id FROM ayuzee_identity.documents WHERE user_id=${own});DELETE FROM ayuzee_identity.managed_grants WHERE user_id=${own};DELETE FROM ayuzee_identity.decisions WHERE application_id IN(SELECT id FROM ayuzee_identity.applications WHERE user_id=${own});DELETE FROM ayuzee_identity.applications WHERE user_id=${own};DELETE FROM ayuzee_identity.documents WHERE user_id=${own};DELETE FROM ayuzee_authority.audit WHERE target_id=${own};DELETE FROM ayuzee_authority.resources WHERE organization_id=${own};DELETE FROM ayuzee_authority.memberships WHERE user_id=${own};DELETE FROM ayuzee_authority.branches WHERE organization_id=${own};DELETE FROM ayuzee_authority.organizations WHERE id=${own};COMMIT;`);
    }
    for (const id of users) expect((await admin.auth.admin.deleteUser(id)).error).toBeNull();
    for (const client of [owner, foreign, reviewer, admin]) client.auth.stopAutoRefresh();
  }
  await writeFile('docs/release/professional-local-result.json', JSON.stringify({ date: '2026-11-05', target: 'Existing loopback-only Supabase Auth, private Storage, PostgREST and PostgreSQL', fingerprints, passed: passed.length, scenarios: passed, syntheticAccountsCleaned: users.length, objectsCleaned: objects.length, hostedChanges: false, providerRequests: 0, paidResources: false }, null, 2) + '\n');
});
describe('native professional approval and scoped permission contracts', { concurrent: false }, () => {
  it('persists profile through the actual gateway without granting a requested profession', async () => {
    const source = api(owner, 'patient'); expect(await source.profile()).toBeNull();
    expect(await source.save({ full_name: 'Synthetic Native Professional', bio: '', city: 'Chennai', public_opt_in: true, category: 'Ayurveda', specialization: 'General', clinic_name: '', experience_years: 0, fee_paise: 0, languages: ['Tamil'], video_available: false, in_clinic_available: true }, 0)).toMatchObject({ revision: 1, fee_paise: 0 });
    expect(await api(foreign, 'patient').profile()).toBeNull(); passed.push('Gateway/native owned profiles and no automatic professional grant');
  });
  it('uploads a measured private document and prevents direct browser reads', async () => {
    const authenticate = documentAuthenticator(owner.auth, 'http://127.0.0.1:54621/auth/v1');
    const upload = createDocumentHandler({ enabled: true, authenticate, documents: {
      async put(path, bytes, mime) { const result = await admin.storage.from(bucket).upload(path, bytes, { contentType: mime, upsert: false }); if (result.error) throw result.error; objects.push(path); },
      async remove(path) { const r = await admin.storage.from(bucket).remove([path]); if (r.error) throw r.error; },
      receipt: async input => worker('document', input),
    } });
    const result = await upload(new Request('http://fixture.invalid/documents', { method: 'POST', headers: { Authorization: 'Bearer ' + ownerToken, 'Content-Type': 'application/pdf' }, body: '%PDF-1.4 synthetic native document' }));
    expect(result.status).toBe(201); document = (await result.json()).id;
    expect((await owner.storage.from(bucket).download(objects[0])).error).not.toBeNull(); expect((await foreign.storage.from(bucket).download(objects[0])).error).not.toBeNull();
    const submitted = await api(owner, 'patient').submit({ category: 'doctor', full_name: 'Synthetic Native Professional', credential_reference: 'SYNTHETIC-NATIVE', issuer: 'Synthetic registry', qualification: 'Synthetic qualification', document_id: document, request_key: randomUUID(), revision: 0 }); application = submitted.id;
    expect(submitted.status).toBe('submitted'); passed.push('Real private Storage upload, measured receipt, direct owner/foreign denial and pending application');
  });
  it('enforces actual MFA before delegated review and then activates exactly once', async () => {
    await worker('delegate', { user_id: users[2], category: 'doctor', workspace: 'doctor_admin', active: true, expires_at: '2099-01-01T00:00:00Z' });
    const source = api(reviewer, 'doctor_admin'); await expect(source.queue('doctor', 1)).rejects.toMatchObject({ code: '42501' });
    const security = createMfaSource(reviewer.auth.mfa, async () => undefined);
    const factor = await security.enroll(); reviewerFactor = factor.id;
    expect(factor.qr).toMatch(/^data:image\/svg\+xml;utf-8,/);
    await security.verify(reviewerFactor, totp(factor.secret));
    expect(await security.status()).toMatchObject({ current: 'aal2', factors: [{ id: reviewerFactor, verified: true }] });
    reviewerToken = (await reviewer.auth.getSession()).data.session!.access_token;
    expect(await source.queue('doctor', 1)).toEqual(expect.arrayContaining([expect.objectContaining({ id: application })]));
    expect(await source.decide({ id: application, revision: 1, outcome: 'approve', registry_checked: true, reason: 'Synthetic registry checked only for local test' })).toMatchObject({ status: 'approval_pending' });
    expect(await worker('apply', { id: application })).toEqual({ applied: true }); expect(await worker('apply', { id: application })).toEqual({ applied: true });
    expect(localSQL(`SELECT count(*) FROM public.user_roles WHERE user_id=${quote(users[0])} AND role='doctor'`)).toBe('1');
    passed.push('Real Auth TOTP step-up, delegated review, pending activation and exactly one role grant');
  });
  it('serves authorized bytes without bearer URLs, and revokes reviewer downloads on factor removal', async () => {
    const documents = { authorize: async (input: Record<string, unknown>) => await worker('authorize_document', input) as DocumentReceipt, async get(path: string) { const r = await admin.storage.from(bucket).download(path); if (r.error) throw r.error; return new Uint8Array(await r.data.arrayBuffer()); } };
    const download = createDocumentDownloadHandler({ enabled: true, authenticate: documentAuthenticator(reviewer.auth, 'http://127.0.0.1:54621/auth/v1'), documents });
    const request = () => new Request('http://fixture.invalid/document?id=' + document + '&workspace=doctor_admin', { headers: { Authorization: 'Bearer ' + reviewerToken } });
    const response = await download(request()); expect(response.status).toBe(200); expect(await response.text()).toBe('%PDF-1.4 synthetic native document');
    expect((await reviewer.auth.mfa.unenroll({ factorId: reviewerFactor })).error).toBeNull();
    expect((await download(request())).status).toBe(404); passed.push('Private proxy download, fresh MFA-factor revocation with a still-signed old token');
  });
  it('connects actual branch memberships and denies foreign scope without a global-role shortcut', async () => {
    expect((await authority('organization', { id: users[0], active: true })).error).toBeNull(); expect((await authority('branch', { id: users[1], organization_id: users[0], active: true })).error).toBeNull();
    expect((await authority('membership', { id: users[2], user_id: users[0], organization_id: users[0], branch_id: users[1], role: 'receptionist', modules: ['registration'], status: 'active', expires_at: '2099-01-01T00:00:00Z' })).error).toBeNull();
    const own = await owner.rpc('account_authority', { p_action: 'memberships', p_payload: {} }); expect(own.error).toBeNull(); expect(own.data.memberships).toEqual([expect.objectContaining({ id: users[2], branch_id: users[1] })]);
    expect((await foreign.rpc('account_authority', { p_action: 'memberships', p_payload: {} })).data).toEqual({ memberships: [] });
    expect((await foreign.rpc('account_authority_worker', { p_action: 'membership', p_payload: { id: users[2], status: 'active' } })).error?.code).toBe('42501');
    const target = users[0];
    expect((await authority('resource', { id: target, organization_id: users[0], branch_id: users[1], module: 'registration', active: true })).error).toBeNull();
    expect((await owner.rpc('account_authority', { p_action: 'probe', p_payload: { membership_id: users[2], resource_id: target, operation: 'write' } })).data).toEqual({ allowed: true });
    expect((await foreign.rpc('account_authority', { p_action: 'probe', p_payload: { membership_id: users[2], resource_id: target, operation: 'write' } })).data).toEqual({ allowed: false });
    passed.push('Real bearer membership source, organization/branch scope, operation probes and service-only provisioning');
  });
  it('denies a signed-out token on both profile API and the private-document endpoint', async () => {
    expect((await owner.auth.signOut()).error).toBeNull();
    const r = await fetch('http://127.0.0.1:54621/rest/v1/rpc/professional_portal', { method: 'POST', headers: { apikey: localConfig().key, Authorization: 'Bearer ' + ownerToken, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_action: 'profile', p_payload: { workspace: 'patient' } }) }); expect(r.status).toBe(403);
    await expect(worker('authorize_document', { id: document, user_id: users[0], session_id: (await owner.auth.getClaims(ownerToken)).data!.claims.session_id, workspace: 'patient', aal: 'aal1' })).rejects.toMatchObject({ code: '42501' }); passed.push('Session revocation denies existing JWT profile and file access');
  });
});
