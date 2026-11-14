import { beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { localClient, localConfig, localSQL } from './localSupabase.mjs';
import { installCandidate, quote } from './programNativeFixture';
import { nativeTotp } from './nativeTotp';
import { accountRoles, hospitalRoles, type HospitalRole } from '../../src/features/access/roles';
import { createEffectiveRoleSource } from '../../src/features/accounts/effectiveRoles';

const users: string[] = [];
const documentIds: string[] = [];
const authorityIds: string[] = [];
let organizationId: string | undefined;
const professionalRoles = ['doctor', 'student', 'therapist', 'provider', 'venue_owner', 'manufacturer'] as const;
const staffRoles = accountRoles.filter(role => role !== 'patient' && !professionalRoles.some(professional => professional === role));
let admin: ReturnType<typeof localClient>;
let issuer: ReturnType<typeof localClient>;
let recipient: ReturnType<typeof localClient>;
let other: ReturnType<typeof localClient>;
let issuerSession: string;

async function installVocabulary() {
  const sql = await readFile('supabase/review-candidates/phase1-role-vocabulary.sql', 'utf8');
  const fingerprint = createHash('sha256').update(sql).digest('hex');
  const exists = localSQL("SELECT to_regclass('local_verification.role_vocabulary_install') IS NOT NULL");
  if (exists === 't') {
    expect(localSQL('SELECT fingerprint FROM local_verification.role_vocabulary_install WHERE singleton')).toBe(fingerprint);
    return;
  }
  const transaction = sql.replace(/^BEGIN;\s*$/m, '').replace(/^COMMIT;\s*$/m, '');
  localSQL(`BEGIN;${transaction}
    CREATE TABLE local_verification.role_vocabulary_install(singleton boolean PRIMARY KEY DEFAULT true CHECK(singleton),fingerprint text NOT NULL);
    INSERT INTO local_verification.role_vocabulary_install(fingerprint) VALUES(${quote(fingerprint)});COMMIT;`);
}

async function verifyTotp(client: ReturnType<typeof localClient>) {
  const factor = await client.auth.mfa.enroll({ factorType: 'totp' });
  expect(factor.error).toBeNull();
  if (factor.error || factor.data.type !== 'totp') throw Error('Local TOTP enrollment failed');
  const result = await client.auth.mfa.challengeAndVerify({ factorId: factor.data.id, code: nativeTotp(factor.data.totp.secret) });
  expect(result.error).toBeNull();
  const claims = await client.auth.getClaims();
  const session = claims.data?.claims.session_id;
  if (typeof session !== 'string') throw Error('Verified local session ID required');
  return session;
}

async function roles(client: ReturnType<typeof localClient>, expectedUser: string) {
  return createEffectiveRoleSource(() => client.rpc('account_effective_roles'))(expectedUser);
}

function worker(action: string, payload: Record<string, unknown>) {
  return admin.rpc('account_staff_worker', {
    p_action: action,
    p_payload: { issuer_id: users[0], issuer_session_id: issuerSession, ...payload },
  });
}

async function invite(role: string, recipientId = users[1]) {
  const payload = {
    recipient: recipientId,
    role,
    request_key: randomUUID(),
    expires_at: new Date(Date.now() + 3600000).toISOString(),
    reason: 'Synthetic local staff assignment approved for verification.',
  };
  const result = await worker('invite', payload);
  expect(result.error).toBeNull();
  const id = result.data?.id;
  if (typeof id !== 'string') throw Error('Expected a local invitation identifier');
  return { id, payload };
}

beforeAll(async () => {
  await installVocabulary();
  await installCandidate('phase1-effective-account.sql', 'effective_account_install', 'ayuzee_identity.staff_invitations');
  localSQL("NOTIFY pgrst,'reload schema'");
  const config = localConfig();
  admin = localClient(config, { service: true });
  issuer = localClient(config);
  recipient = localClient(config);
  other = localClient(config);
  for (const client of [issuer, recipient, other]) {
    const email = 'effective-role-' + randomUUID() + '@example.invalid';
    const password = randomBytes(24).toString('base64url');
    const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    expect(created.error).toBeNull();
    if (!created.data.user) throw Error('Synthetic account could not be created');
    users.push(created.data.user.id);
    expect((await client.auth.signInWithPassword({ email, password })).error).toBeNull();
  }
  localSQL(`INSERT INTO public.user_roles(user_id,role) VALUES(${quote(users[0])},'super_admin')`);
  const claims = await issuer.auth.getClaims();
  issuerSession = String(claims.data?.claims.session_id);
});

afterAll(async () => {
  if (!admin || !users.length) return;
  const ownedUsers = 'ANY(ARRAY[' + users.map(quote).join(',') + ']::uuid[])';
  const ownedDocuments = documentIds.length ? 'ANY(ARRAY[' + documentIds.map(quote).join(',') + ']::uuid[])' : null;
  const ownedAuthority = authorityIds.length ? 'ANY(ARRAY[' + authorityIds.map(quote).join(',') + ']::uuid[])' : null;
  localSQL(`BEGIN;
    ${ownedAuthority && organizationId ? `DELETE FROM ayuzee_authority.audit WHERE target_id=${ownedAuthority} OR target_id=${ownedUsers};
      DELETE FROM ayuzee_authority.assignments WHERE membership_id=${ownedAuthority};
      DELETE FROM ayuzee_authority.memberships WHERE id=${ownedAuthority};
      DELETE FROM ayuzee_authority.resources WHERE id=${ownedAuthority};
      DELETE FROM ayuzee_authority.branches WHERE id=${ownedAuthority};
      DELETE FROM ayuzee_authority.organizations WHERE id=${quote(organizationId)};` : ''}
    DELETE FROM ayuzee_identity.staff_audit WHERE invitation_id IN(SELECT id FROM ayuzee_identity.staff_invitations WHERE recipient=${ownedUsers});
    DELETE FROM ayuzee_identity.staff_assignments WHERE user_id=${ownedUsers};
    DELETE FROM ayuzee_identity.staff_invitations WHERE recipient=${ownedUsers};
    DELETE FROM ayuzee_identity.applications WHERE user_id=${ownedUsers};
    DELETE FROM public.doctors WHERE user_id=${ownedUsers};
    ${ownedDocuments ? `DELETE FROM ayuzee_identity.documents WHERE id=${ownedDocuments};` : ''}
    COMMIT;`);
  for (const userId of users) expect((await admin.auth.admin.deleteUser(userId)).error).toBeNull();
  for (const client of [admin, issuer, recipient, other]) client.auth.stopAutoRefresh();
});

describe('local Auth and effective account roles', { concurrent: false }, () => {
  it('loads the confirmed patient through the application role adapter and preserves enum labels', async () => {
    expect(await roles(recipient, users[1])).toEqual(['patient']);
    const labels = localSQL("SELECT enumlabel FROM pg_enum WHERE enumtypid='public.app_role'::regtype").split('\n');
    expect(labels).toEqual(expect.arrayContaining([...accountRoles, 'store_admin']));
  });

  it('denies staff issuance without current issuer MFA and denies the browser worker route', async () => {
    const result = await worker('invite', {});
    expect(result.error?.code).toBe('42501');
    issuerSession = await verifyTotp(issuer);
    const direct = await issuer.rpc('account_staff_worker', { p_action: 'invite', p_payload: {} });
    expect(direct.error?.code).toBe('42501');
    const invitation = await invite('support_admin');
    expect((await recipient.rpc('account_accept_staff', { p_id: invitation.id })).error?.code).toBe('42501');
    expect((await other.rpc('account_accept_staff', { p_id: invitation.id })).error?.code).toBe('42501');
    await verifyTotp(recipient);
  });

  it('accepts all ten staff roles through the trusted issuer and recipient lifecycle', async () => {
    for (const role of staffRoles) {
      const invitation = await invite(role);
      expect((await worker('invite', invitation.payload)).data?.id).toBe(invitation.id);
      const responses = await Promise.all(Array.from({ length: 3 }, () => recipient.rpc('account_accept_staff', { p_id: invitation.id })));
      for (const response of responses) expect(response.data?.status).toBe('accepted');
      expect(await roles(recipient, users[1])).not.toContain(role);
      const activation = { id: invitation.id, reason: 'Synthetic current recipient approval verified.' };
      expect((await worker('activate', activation)).data?.status).toBe('active');
      expect((await worker('activate', activation)).data?.status).toBe('active');
      expect(await roles(recipient, users[1])).toContain(role);
      expect(await roles(other, users[2])).not.toContain(role);
      expect(localSQL(`SELECT count(*) FROM ayuzee_identity.staff_audit WHERE invitation_id=${quote(invitation.id)} AND action='activate'`)).toBe('1');
      expect((await worker('revoke', { id: invitation.id, reason: 'Synthetic independent revocation verified.' })).data?.status).toBe('revoked');
      expect(await roles(recipient, users[1])).not.toContain(role);
    }
  });

  it('projects each of the six professional categories only while its verification permits access', async () => {
    for (const role of professionalRoles) {
      localSQL(`INSERT INTO public.user_roles(user_id,role) VALUES(${quote(users[1])},${quote(role)})`);
      expect(await roles(recipient, users[1])).not.toContain(role);
      const documentId = randomUUID();
      documentIds.push(documentId);
      localSQL(`INSERT INTO ayuzee_identity.documents(id,user_id,object_path,sha256,mime,bytes)
        VALUES(${quote(documentId)},${quote(users[1])},${quote('synthetic-native-role/'+documentId)},repeat('a',64),'application/pdf',24);
        INSERT INTO ayuzee_identity.applications(user_id,category,full_name,credential_reference,issuer,qualification,document_id,status,request_key,request_body)
        VALUES(${quote(users[1])},${quote(role)},'Synthetic role fixture','Fixture reference','Fixture institution','Fixture verification',${quote(documentId)},'approved',${quote(randomUUID())},'{}');`);
      expect(await roles(recipient, users[1])).toContain(role);
      expect(await roles(other, users[2])).not.toContain(role);
      localSQL(`UPDATE ayuzee_identity.applications SET status='suspended' WHERE user_id=${quote(users[1])} AND category=${quote(role)}`);
      expect(await roles(recipient, users[1])).not.toContain(role);
    }
    expect(await roles(recipient, users[1])).toEqual(['patient']);
  });

  it('checks all twelve hospital roles against their assigned branch and operation', async () => {
    const modules: Record<HospitalRole, string> = {
      owner: 'reports', branch_admin: 'administration', branch_doctor: 'clinical',
      franchise_doctor: 'clinical', therapist: 'therapy', pharmacist: 'pharmacy',
      lab_tech: 'laboratory', receptionist: 'registration', camp_doctor: 'clinical',
      nurse: 'nursing', venue_partner: 'venues', service_provider: 'services',
    };
    const credentials = ['branch_doctor', 'franchise_doctor', 'camp_doctor', 'therapist', 'pharmacist', 'lab_tech', 'nurse'];
    const makeId = () => { const id = randomUUID(); authorityIds.push(id); return id; };
    const organization = makeId();
    organizationId = organization;
    const branch = makeId();
    const foreignBranch = makeId();
    const expires = new Date(Date.now() + 3600000).toISOString();
    const provision = async (action: string, payload: Record<string, unknown>) => {
      const result = await admin.rpc('account_authority_worker', {
        p_action: action, p_payload: { ...payload, reason: 'Synthetic scoped hospital access verification.' },
      });
      expect(result.error).toBeNull();
    };
    const probe = async (client: ReturnType<typeof localClient>, membership: string, resource: string, operation = 'read') => {
      const result = await client.rpc('account_authority', {
        p_action: 'probe', p_payload: { membership_id: membership, resource_id: resource, operation },
      });
      expect(result.error).toBeNull();
      return result.data?.allowed;
    };
    await provision('organization', { id: organization, active: true });
    for (const id of [branch, foreignBranch]) await provision('branch', { id, organization_id: organization, active: true });
    for (const role of hospitalRoles) {
      const module = modules[role];
      const membership = makeId();
      const resource = makeId();
      const foreignResource = makeId();
      const scoped = { organization_id: organization, branch_id: branch };
      const member = { ...scoped, id: membership, user_id: users[2], role, modules: [module], expires_at: expires };
      await provision('membership', { ...member, status: 'pending' });
      await provision('resource', { ...scoped, id: resource, module, active: true });
      await provision('resource', { ...scoped, branch_id: foreignBranch, id: foreignResource, module, active: true });
      expect(await probe(other, membership, resource)).toBe(false);
      if (credentials.includes(role)) await provision('credential', {
        user_id: users[2], role, reference_sha256: 'a'.repeat(64), expires_at: expires, active: true,
      });
      await provision('membership', { ...member, status: 'active' });
      if (['clinical', 'therapy', 'nursing'].includes(module)) {
        expect(await probe(other, membership, resource)).toBe(false);
        await provision('assignment', { id: resource, membership_id: membership, expires_at: expires, active: true });
      }
      expect(await probe(other, membership, resource)).toBe(true);
      expect(await probe(other, membership, resource, 'unsupported')).toBe(false);
      expect(await probe(other, membership, foreignResource)).toBe(false);
      expect(await probe(recipient, membership, resource)).toBe(false);
      await provision('membership', { ...member, status: 'active', expires_at: '2000-01-01T00:00:00Z' });
      expect(await probe(other, membership, resource)).toBe(false);
    }
  });

  it('blocks use of a still-signed session after the database session is removed', async () => {
    const claims = await recipient.auth.getClaims();
    const sessionId = claims.data?.claims.session_id;
    if (typeof sessionId !== 'string') throw Error('Current fixture session required');
    localSQL(`DELETE FROM auth.sessions WHERE id=${quote(sessionId)} AND user_id=${quote(users[1])}`);
    expect((await recipient.rpc('account_effective_roles')).error?.code).toBe('42501');
  });
});
