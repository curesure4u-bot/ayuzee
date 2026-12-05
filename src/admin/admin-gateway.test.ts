import { generateKeyPair, SignJWT, UnsecuredJWT } from 'jose';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { createAdminGateway } from '../../server/admin-gateway';
import { stagingUrl } from '../auth/config';

const origin = 'https://admin.ayuzee.com';
const issuer = 'https://ayuzee-fixture.cloudflareaccess.com';
const audience = 'a'.repeat(64);
const userId = '00000000-0000-4000-8000-000000000001';
const sessionId = '00000000-0000-4000-8000-000000000002';
const supabase = stagingUrl;
const settings: Record<string, string> = {
  ADMIN_ACCESS_ISSUER: issuer, ADMIN_ACCESS_AUDIENCE: audience, ADMIN_ORIGIN: origin,
  ADMIN_ALLOWED_EMAILS: 'admin@example.invalid', VITE_SUPABASE_URL: supabase,
  VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test', SUPABASE_SERVICE_ROLE_KEY: 'test-service-role',
};
let signing: Awaited<ReturnType<typeof generateKeyPair>>;
beforeAll(async () => { signing = await generateKeyPair('RS256'); });

const expires = () => Math.floor(Date.now() / 1000) + 300;

async function accessToken(overrides: Record<string, unknown> = {}) {
  return new SignJWT({ email: 'admin@example.invalid', type: 'app', iss: issuer, aud: audience, sub: 'approved-id',
    iat: expires() - 300, exp: expires(), ...overrides })
    .setProtectedHeader({ alg: 'RS256' }).sign(signing.privateKey);
}

const user = { id: userId, email: 'admin@example.invalid', email_confirmed_at: '2026-12-04T00:00:00Z',
  factors: [{ factor_type: 'totp', status: 'verified' }] };
const verifyReply = () => Response.json(user);
const authenticatedToken = async (overrides: Record<string, unknown> = {}) => new SignJWT({
  sub: userId, session_id: sessionId, iss: supabase + '/auth/v1', exp: expires(),
  aal: 'aal2', amr: [{ method: 'totp' }], role: 'authenticated', ...overrides,
}).setProtectedHeader({ alg: 'RS256' }).sign(signing.privateKey);

function setup(mode: 'local' | 'protected' = 'protected', identity = verifyReply, overrides = {}) {
  const env: Record<string, string> = { ...settings, ...overrides };
  const transport = vi.fn<typeof fetch>(async (url) => String(url).includes('/auth/v1/user')
    ? identity() : Response.json({ pendingApprovals: 0 }));
  const handler = createAdminGateway(name => env[name], mode, transport, async () => signing.publicKey);
  return { handler, transport };
}

function command(
  token: string,
  access?: string,
  input: Record<string, unknown> = { action: 'overview' },
  app = origin,
  source = app,
) {
  const headers = new Headers({ Authorization: 'Bearer ' + token, Origin: source, 'Content-Type': 'application/json' });
  if (access) headers.set('Cf-Access-Jwt-Assertion', access);
  return new Request(app + '/admin/api', { method: 'POST', headers, body: JSON.stringify(input) });
}

describe('administration origin', () => {
  it('denies missing and invalid Access tokens, including unauthenticated static assets', async () => {
    const { handler } = setup();
    const next = vi.fn(async () => new Response('login page'));
    for (const token of [undefined, 'not.a.jwt', new UnsecuredJWT({ iss: issuer }).encode(),
      await accessToken({ type: 'service' }), await accessToken({ exp: expires() - 600 }),
      await accessToken({ aud: 'wrong' }), await accessToken({ iss: 'https://other.cloudflareaccess.com' }),
      await accessToken({ email: 'unapproved@example.invalid' })]) {
      const res = await handler(new Request(origin + '/assets/admin.js', { headers: token ? { 'Cf-Access-Jwt-Assertion': token } : {} }), next);
      expect(res.status).toBe(403);
    }
    expect(next).not.toHaveBeenCalled();
  });

  it('protects Netlify aliases even with an otherwise valid Access token', async () => {
    const { handler } = setup();
    const next = vi.fn(async () => new Response('protected'));
    const headers = { 'Cf-Access-Jwt-Assertion': await accessToken() };
    expect((await handler(new Request('https://alias.netlify.app/admin/login', { headers }), next)).status).toBe(403);
    const allowed = await handler(new Request(origin + '/admin/login', { headers }), next);
    expect(allowed.headers.get('Cache-Control')).toBe('private, no-store');
    expect(await allowed.text()).toBe('protected');
  });

  it('denies missing provider setup and a LAN request in localhost mode', async () => {
    const { handler } = setup('protected', verifyReply, { ADMIN_ACCESS_AUDIENCE: '' });
    const jwt = await accessToken();
    const headers = { 'Cf-Access-Jwt-Assertion': jwt };
    expect((await handler(new Request(origin, { headers }))).status).toBe(403);
    const wrongDatabase = setup('protected', verifyReply, { VITE_SUPABASE_URL: 'https://another.supabase.co' });
    expect((await wrongDatabase.handler(new Request(origin, { headers }))).status).toBe(503);
    const local = setup('local');
    expect((await local.handler(new Request('http://192.168.0.10:5173/admin/login'))).status).toBe(403);
  });
});

describe('administrative API', () => {
  it('binds the Access identity and requires a token confirmed by Supabase', async () => {
    const jwt = await accessToken();
    const token = await authenticatedToken();
    for (const identity of [() => Response.json({ ...user, email: 'other@example.invalid' }),
      () => Response.json({ ...user, email_confirmed_at: null }), () => new Response(null, { status: 401 })]) {
      const { handler, transport } = setup('protected', identity);
      expect((await handler(command(token, jwt))).status).toBeGreaterThanOrEqual(400);
      expect(transport).toHaveBeenCalledTimes(1);
    }
  });

  it('requires TOTP AAL2 and an actor-bound session before making a privileged request', async () => {
    const jwt = await accessToken();
    for (const invalid of [{ aal: 'aal1' }, { amr: [{ method: 'password' }] }, { sub: sessionId }, { session_id: 'unknown' }]) {
      const { handler, transport } = setup();
      expect((await handler(command(await authenticatedToken(invalid), jwt))).status).toBe(403);
      expect(transport).toHaveBeenCalledTimes(1);
    }
  });

  it('takes actor IDs from authorized claims and rejects unsupported commands', async () => {
    const { handler, transport } = setup();
    const token = await authenticatedToken();
    const jwt = await accessToken();
    expect((await handler(command(token, jwt, { action: 'approve', id: userId, kind: 'doctor' }))).status).toBe(400);
    expect((await handler(command(token, jwt, { action: 'store', operation: 'unlisted' }))).status).toBe(400);
    const reply = await handler(command(token, jwt, { action: 'overview', actor_user_id: sessionId }));
    expect(reply.status).toBe(200);
    const [url, params] = transport.mock.calls.at(-1)!;
    expect(String(url)).toMatch(/\/rpc\/phase4_admin_overview$/);
    expect(JSON.parse(String(params?.body))).toEqual({ actor_user_id: userId, actor_session_id: sessionId });
  });

  it('keeps localhost authenticated and checks request origin', async () => {
    const { handler, transport } = setup('local');
    const app = 'http://localhost:5173';
    const token = await authenticatedToken();
    expect((await handler(command('', undefined, { action: 'overview' }, app))).status).toBe(401);
    expect((await handler(command(token, undefined, { action: 'overview' }, app, 'https://other.invalid'))).status).toBe(403);
    expect(transport).not.toHaveBeenCalled();
    expect((await handler(command(token, undefined, { action: 'overview' }, app))).status).toBe(200);
  });
});
