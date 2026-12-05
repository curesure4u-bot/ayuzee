import { createClient } from '@supabase/supabase-js';
import { getStagingConfig } from './config';
import { isAdministrator, readEffectiveRoles } from './roles';
import { createSessionStore } from './session';

function connect() {
  const config = getStagingConfig(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY);
  if (!config) return null;

  const client = createClient(config.url, config.key, {
    auth: { storageKey: 'ayuzee-v2-auth', detectSessionInUrl: false },
  });

  const store = createSessionStore({
    async readToken() {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      return data.session?.access_token ?? null;
    },
    listen(callback) {
      const { data } = client.auth.onAuthStateChange(callback);
      return () => data.subscription.unsubscribe();
    },
    async verify(token) {
      const [identity, assurance, grants] = await Promise.all([
        client.auth.getUser(token),
        client.auth.mfa.getAuthenticatorAssuranceLevel(token),
        fetch(`${config.url}/rest/v1/rpc/account_effective_roles`, {
          method: 'POST',
          headers: { apikey: config.key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: '{}',
          credentials: 'omit',
          cache: 'no-store',
          signal: AbortSignal.timeout(10000),
        }),
      ]);

      if (identity.error || !identity.data.user) throw identity.error ?? new Error('Missing authenticated account.');
      if (assurance.error) throw assurance.error;
      if (!grants.ok) throw new Error('Account grants could not be verified.');

      const roles = readEffectiveRoles(await grants.json(), identity.data.user.id);
      const factors = identity.data.user.factors?.filter(factor => factor.factor_type === 'totp' && factor.status === 'verified') ?? [];
      const isAal2 = assurance.data.currentLevel === 'aal2';
      const usedTotp = assurance.data.currentAuthenticationMethods.some(method =>
        typeof method === 'string' ? method === 'totp' : method.method === 'totp',
      );

      const staffNeedsTotp = roles.some(isAdministrator) && (!isAal2 || !usedTotp || !factors.length);
      const accountNeedsMfa = assurance.data.nextLevel === 'aal2' && !isAal2;

      if (staffNeedsTotp || accountNeedsMfa) {
        return {
          status: 'mfa',
          factors: factors.map(factor => ({ id: factor.id, name: factor.friendly_name || 'Authenticator app' })),
        };
      }
      return { status: 'ready', account: { userId: identity.data.user.id, roles } };
    },
  });

  return { client, store };
}

const connection = connect();
export const supabase = connection?.client;
export const auth = supabase?.auth;
export const authStore = connection?.store ?? createSessionStore(null);
let mutationInProgress = false;

export async function runAuthMutation<Result>(operation: () => Promise<Result>): Promise<Result> {
  if (mutationInProgress) throw new Error('An account request is already in progress.');
  mutationInProgress = true;
  try {
    return await operation();
  } finally {
    mutationInProgress = false;
  }
}
