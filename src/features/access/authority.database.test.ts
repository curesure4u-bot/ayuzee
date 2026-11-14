// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { professionalFixture } from '../../../tests/database/professional-fixture.mjs';
import { id } from '../../../tests/database/scoped-fixture.mjs';
import { hospitalRoles } from './roles';
import { hospitalRoleModules } from './policy';
const db = new PGlite();
const query = (sql: string, args: unknown[] = []) => db.query<Record<string, unknown>>(sql, args);
async function as(n: number, role: string, action: () => Promise<unknown>, aal?: string) {
  await db.exec(`SET SESSION AUTHORIZATION authenticator;SET ROLE ${role}`);
  try { await db.query("SELECT set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claim.role',$2,false),set_config('request.jwt.claims',$3,false)", [n ? id(n) : '', role, JSON.stringify({ sub: n ? id(n) : '', role, aal, session_id: n ? '10000000-0000-4000-8000-' + String(n).padStart(12, '0') : null })]); return await action(); }
  finally { await db.exec("SET SESSION AUTHORIZATION postgres;RESET ROLE;SELECT set_config('request.jwt.claim.sub','',false),set_config('request.jwt.claim.role','',false),set_config('request.jwt.claims','',false)"); }
}
const api = (n: number, action: string, payload: Record<string, unknown> = {}, aal = 'aal2') => as(n, 'authenticated', async () => (await query('SELECT public.account_authority($1,$2) value', [action, payload])).rows[0].value, aal);
const worker = (action: string, payload: Record<string, unknown>) => as(0, 'service_role', async () => (await query('SELECT public.account_authority_worker($1,$2) value', [action, { reason: 'Synthetic trusted assignment only', ...payload }])).rows[0].value);
const membershipId = (i: number) => id(9000 + i);
const resourceId = (i: number) => id(9500 + i);
beforeAll(async () => {
  await professionalFixture(db);
  await db.exec(await readFile('supabase/review-candidates/phase1-operation-authority.sql', 'utf8'));
  await db.exec(await readFile('supabase/review-candidates/phase1-scoped-authority-lifecycle.sql', 'utf8'));
  for (const n of [201, 202]) await worker('organization', { id: id(n), active: true });
  for (const [n, org] of [[101, 201], [102, 201], [103, 202]]) await worker('branch', { id: id(n), organization_id: id(org), active: true });
  for (const [i, role] of hospitalRoles.entries()) {
    const module = hospitalRoleModules[role][0];
    if (['therapist', 'pharmacist', 'lab_tech', 'nurse'].includes(role)) await worker('credential', { user_id: id(4), role, reference_sha256: 'a'.repeat(64), expires_at: '2099-01-01T00:00:00Z', active: true });
    await worker('membership', { id: membershipId(i), user_id: id(4), organization_id: id(201), branch_id: id(101), role, modules: [...hospitalRoleModules[role]], status: 'active', expires_at: '2099-01-01T00:00:00Z' });
    await worker('resource', { id: resourceId(i), organization_id: id(201), branch_id: id(101), module, active: true });
    await worker('assignment', { id: resourceId(i), membership_id: membershipId(i), active: true, expires_at: '2099-01-01T00:00:00Z' });
  }
}, 15000);
afterAll(() => db.close());
describe('authoritative hospital/operation scope', { concurrent: false }, () => {
  it.each(hospitalRoles)('%s permits its actual module and rejects another actor, role and invented operations', async role => {
    const i = hospitalRoles.indexOf(role), payload = { membership_id: membershipId(i), resource_id: resourceId(i), operation: 'read' };
    expect(await api(4, 'probe', payload)).toEqual({ allowed: true });
    expect(await api(1, 'probe', payload)).toEqual({ allowed: false });
    expect(await api(5, 'probe', payload)).toEqual({ allowed: false });
    expect(await api(6, 'probe', payload)).toEqual({ allowed: false });
    expect(await api(4, 'probe', { ...payload, operation: 'super_admin' })).toEqual({ allowed: false });
  });
  it('returns only current owned memberships, using bounded keyset pages', async () => {
    expect(await api(1, 'memberships')).toEqual({ memberships: [] });
    expect(await api(4, 'memberships')).toMatchObject({ memberships: expect.arrayContaining([expect.objectContaining({ id: membershipId(0), branch_id: id(101) })]) });
    expect(await api(4, 'memberships', { after: membershipId(11) })).toEqual({ memberships: [] });
    await expect(api(4, 'memberships', { user_id: id(1) })).rejects.toMatchObject({ code: '22023' });
  });
  it('denies same-role records in another branch or organization', async () => {
    for (const [n, org, branch] of [[9801, 201, 102], [9802, 202, 103]]) {
      await worker('resource', { id: id(n), organization_id: id(org), branch_id: id(branch), module: 'clinical', active: true });
      expect(await api(4, 'probe', { membership_id: membershipId(2), resource_id: id(n), operation: 'read' })).toEqual({ allowed: false });
      await expect(worker('assignment', { id: id(n), membership_id: membershipId(2), active: true, expires_at: '2099-01-01T00:00:00Z' })).rejects.toMatchObject({ code: '42501' });
    }
  });
  it('requires current case assignment independently of clinical membership', async () => {
    await worker('assignment', { id: resourceId(2), membership_id: membershipId(2), active: false, expires_at: '2099-01-01T00:00:00Z' });
    expect(await api(4, 'probe', { membership_id: membershipId(2), resource_id: resourceId(2), operation: 'write' })).toEqual({ allowed: false });
    await worker('assignment', { id: resourceId(2), membership_id: membershipId(2), active: true, expires_at: '2099-01-01T00:00:00Z' });
  });
  it('requires MFA for signing, dispensing, verification, export and role administration', async () => {
    for (const [i, operation] of [[0, 'invite'], [0, 'revoke'], [2, 'sign'], [5, 'dispense'], [6, 'verify']] as const) {
      const payload = { membership_id: membershipId(i), resource_id: resourceId(i), operation };
      expect(await api(4, 'probe', payload, 'aal1')).toEqual({ allowed: false });
      expect(await api(4, 'probe', payload)).toEqual({ allowed: true });
    }
    await worker('resource', { id: id(9901), organization_id: id(201), branch_id: id(101), module: 'reports', active: true });
    for (const i of [0, 1]) {
      const payload = { membership_id: membershipId(i), resource_id: id(9901), operation: 'export' };
      expect(await api(4, 'probe', payload, 'aal1')).toEqual({ allowed: false });
      expect(await api(4, 'probe', payload)).toEqual({ allowed: true });
    }
    const payload = { membership_id: membershipId(2), resource_id: resourceId(2), operation: 'sign' };
    expect(await as(4, 'authenticated', async () => (await query('SELECT public.account_authority($1,$2) value', ['probe', payload])).rows[0].value, undefined)).toEqual({ allowed: false });
    // Missing and empty claims both default to the lower assurance level.
    expect(await api(4, 'probe', payload, '')).toEqual({ allowed: false });
  });
  it('performs a fresh assertion inside the command, including after prior permission probes', async () => {
    const payload = { membership_id: membershipId(2), resource_id: resourceId(2), operation: 'write' };
    expect(await api(4, 'probe', payload)).toEqual({ allowed: true });
    await expect(as(4, 'authenticated', () => query('SELECT ayuzee_authority.assert_operation($1,$2,$3)', [membershipId(2), resourceId(2), 'write']), 'aal2')).resolves.toBeDefined();
    await worker('membership', { id: membershipId(2), user_id: id(4), organization_id: id(201), branch_id: id(101), role: 'branch_doctor', modules: ['clinical'], status: 'revoked', expires_at: '2099-01-01T00:00:00Z' });
    await expect(as(4, 'authenticated', () => query('SELECT ayuzee_authority.assert_operation($1,$2,$3)', [membershipId(2), resourceId(2), 'write']))).rejects.toMatchObject({ code: '42501' });
    expect(await api(4, 'probe', payload)).toEqual({ allowed: false });
  });
  it('denies expiry and inactive organization without allowing owner shortcuts', async () => {
    await worker('organization', { id: id(201), active: false });
    expect(await api(4, 'probe', { membership_id: membershipId(0), resource_id: resourceId(0), operation: 'read' })).toEqual({ allowed: false });
    await worker('organization', { id: id(201), active: true });
    await query("UPDATE ayuzee_authority.memberships SET expires_at='2000-01-01' WHERE id=$1", [membershipId(0)]);
    expect(await api(4, 'probe', { membership_id: membershipId(0), resource_id: resourceId(0), operation: 'read' })).toEqual({ allowed: false });
  });
  it('keeps provisioning, custom modules, scope changes and raw tables inaccessible', async () => {
    for (const n of [1, 5, 6, 11]) await expect(as(n, 'authenticated', () => query('SELECT public.account_authority_worker($1,$2)', ['organization', { id: id(201), active: true }]))).rejects.toMatchObject({ code: '42501' });
    for (const table of ['organizations', 'branches', 'memberships', 'resources', 'assignments', 'role_operations', 'delegations', 'audit']) await expect(as(4, 'authenticated', () => query('SELECT * FROM ayuzee_authority.' + table))).rejects.toMatchObject({ code: '42501' });
    await expect(worker('membership', { id: id(9990), user_id: id(4), organization_id: id(201), branch_id: id(101), role: 'nurse', modules: ['finance'], status: 'active', expires_at: '2099-01-01T00:00:00Z' })).rejects.toMatchObject({ code: '22023' });
    await expect(worker('branch', { id: id(101), organization_id: id(202), active: true })).rejects.toMatchObject({ code: '22023' });
    expect((await query('SELECT count(*) n FROM ayuzee_authority.audit')).rows[0].n).toBeGreaterThan(30);
  });
  it('requires verified professional evidence and immediately denies a revoked credential', async () => {
    const role = 'pharmacist', i = hospitalRoles.indexOf(role), payload = { membership_id: membershipId(i), resource_id: resourceId(i), operation: 'dispense' };
    expect(await api(4, 'probe', payload)).toEqual({ allowed: true });
    await worker('credential', { user_id: id(4), role, reference_sha256: 'a'.repeat(64), active: false, expires_at: '2099-01-01T00:00:00Z' });
    expect(await api(4, 'probe', payload)).toEqual({ allowed: false });
  });
  it('requires explicit finance delegation even for a specialized administrator and rechecks it inside settlement', async () => {
    await query("INSERT INTO public.user_roles(user_id,role) VALUES($1,'accounts_admin')", [id(4)]);
    await worker('resource', { id: id(9991), organization_id: id(201), branch_id: id(101), module: 'finance', active: true });
    const probe = { workspace: 'accounts_admin', resource_id: id(9991), operation: 'settle' };
    expect(await api(4, 'delegated_probe', probe)).toEqual({ allowed: false });
    const delegation = { id: id(9992), user_id: id(4), workspace: 'accounts_admin', organization_id: id(201), branch_id: id(101), module: 'finance', operations: ['read', 'approve', 'settle', 'export'], expires_at: '2099-01-01T00:00:00Z', active: true };
    await worker('delegation', delegation);
    expect(await api(4, 'delegated_probe', probe, 'aal1')).toEqual({ allowed: false });
    expect(await api(4, 'delegated_probe', probe)).toEqual({ allowed: true });
    expect(await api(4, 'delegated_probe', { ...probe, workspace: 'orders_admin' })).toEqual({ allowed: false });
    await expect(as(4, 'authenticated', () => query('SELECT ayuzee_authority.assert_delegated($1,$2,$3)', ['accounts_admin', id(9991), 'settle']), 'aal2')).resolves.toBeDefined();
    await worker('delegation', { ...delegation, active: false });
    await expect(as(4, 'authenticated', () => query('SELECT ayuzee_authority.assert_delegated($1,$2,$3)', ['accounts_admin', id(9991), 'settle']), 'aal2')).rejects.toMatchObject({ code: '42501' });
  });
  it('does not trust a still-signed token after signout', async () => {
    await query('DELETE FROM auth.sessions WHERE user_id=$1', [id(4)]);
    await expect(api(4, 'memberships')).rejects.toMatchObject({ code: '42501' });
  });
});
