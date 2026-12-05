// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { stagingUrl } from './config';

const fixtures = vi.hoisted(() => ({
  getUser: vi.fn(),
  getAssurance: vi.fn(),
  createClient: vi.fn(),
}));

vi.mock('@supabase/supabase-js', () => ({ createClient: fixtures.createClient }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
  vi.clearAllMocks();
});

async function verifyAccount({ roles, factors, currentLevel, currentAuthenticationMethods }: {
  roles: string[];
  factors: { id: string; factor_type: string; status: string }[];
  currentLevel: string;
  currentAuthenticationMethods: string[];
}) {
  vi.stubEnv('VITE_SUPABASE_URL', stagingUrl);
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_fixture');
  const fetcher = vi.fn(async () => ({
    ok: true,
    json: async () => ({ user_id: 'fixture-id', roles }),
  }));
  vi.stubGlobal('fetch', fetcher);
  fixtures.getUser.mockResolvedValue({ data: { user: { id: 'fixture-id', factors, user_metadata: { role: 'admin' } } } });
  fixtures.getAssurance.mockResolvedValue({ data: {
    currentLevel, nextLevel: factors.length ? 'aal2' : currentLevel, currentAuthenticationMethods,
  } });
  fixtures.createClient.mockReturnValue({ auth: {
    getSession: async () => ({ data: { session: { access_token: 'current-token' } } }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
    getUser: fixtures.getUser,
    mfa: { getAuthenticatorAssuranceLevel: fixtures.getAssurance },
  } });

  const { authStore } = await import('./supabase');
  const stop = authStore.subscribe(() => {});
  try {
    await vi.waitFor(() => expect(authStore.getSnapshot().status).not.toBe('loading'));
    expect(fixtures.getUser).toHaveBeenCalledWith('current-token');
    expect(fixtures.getAssurance).toHaveBeenCalledWith('current-token');
    expect(fetcher).toHaveBeenCalledWith(`${stagingUrl}/rest/v1/rpc/account_effective_roles`, expect.objectContaining({
      headers: expect.objectContaining({ Authorization: 'Bearer current-token' }),
    }));
    return authStore.getSnapshot();
  } finally {
    stop();
  }
}

it('does not initialize auth when no staging key is configured', async () => {
  vi.stubEnv('VITE_SUPABASE_URL', stagingUrl);
  vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', '');

  const { auth, authStore } = await import('./supabase');
  expect(auth).toBeUndefined();
  expect(authStore.getSnapshot()).toEqual({ status: 'unavailable' });
  expect(fixtures.createClient).not.toHaveBeenCalled();
});

it('ignores roles in editable profile metadata', async () => {
  expect(await verifyAccount({ roles: ['patient'], factors: [], currentLevel: 'aal1', currentAuthenticationMethods: ['password'] }))
    .toEqual({ status: 'ready', account: { userId: 'fixture-id', roles: ['patient'] } });
});

it('requires a currently verified TOTP factor for staff despite a prior AAL2 claim', async () => {
  expect(await verifyAccount({ roles: ['orders_admin'], factors: [], currentLevel: 'aal2', currentAuthenticationMethods: ['totp'] }))
    .toEqual({ status: 'mfa', factors: [] });
});

it('requires a TOTP challenge when an administrative session used a different factor', async () => {
  expect(await verifyAccount({
    roles: ['admin'], factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }],
    currentLevel: 'aal2', currentAuthenticationMethods: ['phone'],
  })).toEqual({ status: 'mfa', factors: [{ id: 'f1', name: 'Authenticator app' }] });
});

it('accepts an effective staff grant backed by a current TOTP session', async () => {
  expect(await verifyAccount({
    roles: ['orders_admin'], factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }],
    currentLevel: 'aal2', currentAuthenticationMethods: ['password', 'totp'],
  })).toEqual({ status: 'ready', account: { userId: 'fixture-id', roles: ['orders_admin'] } });
});
