import { useSyncExternalStore } from 'react';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { createAccountActions, type AccountAuth } from '../../../src/features/accounts/actions';
import { createAccountStore, type AccountDetails } from '../../../src/features/accounts/sessionStore';
import { requestedType, type AccountType } from '../../../src/features/accounts/model';
import { sessionFor } from '../../../src/test/accountFixtures';
import { queryClient } from '../../../src/lib/queryClient';
import type { AccountRole } from '../../../src/features/access/roles';

let current: Session | null = null;
let metadata: Record<string, unknown> = {};
let account: AccountDetails = { roles: ['patient'], fullName: 'Local Account', requestedRole: 'patient', completedAt: null };
const observers = new Set<(event: AuthChangeEvent, session: Session | null) => void>();
const emit = (event: AuthChangeEvent) => observers.forEach(observer => observer(event, current));
const stagingKey = 'ayuzee-local-demo-account-v1';
let persistStagingAccount = false;

export function restoreStagingAccount() {
  persistStagingAccount = true;
  try {
    const saved = sessionStorage.getItem(stagingKey);
    if (!saved) return;
    const previous = JSON.parse(saved) as { account: AccountDetails; userId: string | null; metadata: Record<string, unknown> };
    account = previous.account;
    metadata = previous.metadata;
    if (previous.userId) {
      current = sessionFor(previous.userId);
      current.user.user_metadata = metadata;
    }
  } catch {
    // A browser with storage disabled can still use the in-memory fixture.
  }
}

function saveStagingAccount() {
  if (!persistStagingAccount) return;
  try {
    sessionStorage.setItem(stagingKey, JSON.stringify({ account, userId: current?.user.id ?? null, metadata }));
  } catch {
    // The current browser session remains usable without storage.
  }
}

const signedIn = () => {
  current = sessionFor('local-fixture');
  current.user.user_metadata = metadata;
  saveStagingAccount();
  emit('SIGNED_IN');
  return current;
};
const auth = {
  signUp: async (input: { options: { data: Record<string,unknown> } }) => { metadata = input.options.data; account = { roles: ['patient'], fullName: String(metadata.full_name), requestedRole: 'patient', completedAt: null }; saveStagingAccount(); return { data: { session: null }, error: null }; },
  signInWithPassword: async () => ({ data: { session: signedIn() }, error: null }),
  resend: async () => ({ error: null }), resetPasswordForEmail: async () => ({ error: null }),
  exchangeCodeForSession: async (code: string) => ({ data: { session: signedIn(), redirectType: code === 'recovery' ? 'recovery' : null }, error: null }),
  verifyOtp: async () => ({ data: { session: signedIn() }, error: null }), setSession: async () => ({ data: { session: signedIn() }, error: null }),
  getSession: async () => ({ data: { session: current }, error: null }), getUser: async () => ({ data: { user: current?.user }, error: null }),
  updateUser: async () => ({ error: null }), signOut: async () => { current = null; saveStagingAccount(); emit('SIGNED_OUT'); return { error: null }; },
};
export const accountStore = createAccountStore({ getSession: async () => current, loadAccount: async () => account,
  listen: observer => { observers.add(observer); return () => { observers.delete(observer); }; }, clearPrivateData: clearPrivateQueries });
export function clearPrivateQueries() {
  void queryClient.cancelQueries();
  queryClient.clear();
}
export function chooseStagingRole(role: AccountRole) {
  account = { roles: [role], fullName: 'Sample Ayuzee member', requestedRole: 'patient', completedAt: '2026-11-14' };
  metadata = {};
  current = sessionFor('staging-' + role);
  saveStagingAccount();
  emit('SIGNED_IN');
}
export const useAccountSession = () => useSyncExternalStore(accountStore.subscribe, accountStore.getSnapshot, accountStore.getSnapshot);
export const accountActions = createAccountActions({ auth: auth as unknown as AccountAuth, origin: () => window.location.origin,
  storage: () => sessionStorage, scrubLink: () => history.replaceState({}, '', location.pathname), clearPrivateData: accountStore.clear,
  updatePassword: async () => {} });
export async function completeOnboarding(fullName: string, type: AccountType) {
  account = { ...account, fullName, requestedRole: requestedType(type), completedAt: new Date().toISOString() };
  saveStagingAccount();
  await accountStore.refresh();
}
