// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { createSessionStore, type AuthState } from './session';

type Verified = Extract<AuthState, { status: 'ready' | 'mfa' }>;

it('ignores a stale role lookup after sign-out', async () => {
  let notify = () => {};
  let token: string | null = 'first-token';
  let complete: (value: Verified) => void = () => {};
  const verify = vi.fn(() => new Promise<Verified>(resolve => { complete = resolve; }));
  const store = createSessionStore({
    readToken: async () => token,
    listen: callback => { notify = callback; return () => {}; },
    verify,
  });
  const unsubscribe = store.subscribe(() => {});

  await vi.waitFor(() => expect(verify).toHaveBeenCalledWith('first-token'));
  token = null;
  notify();
  complete({ status: 'ready', account: { userId: 'fixture-id', roles: ['doctor'] } });
  await vi.waitFor(() => expect(store.getSnapshot()).toEqual({ status: 'signed-out' }));
  unsubscribe();
});

it('clears previous access during account revalidation and fails closed on errors', async () => {
  const verify = vi.fn<() => Promise<Verified>>()
    .mockResolvedValueOnce({ status: 'ready', account: { userId: 'fixture-id', roles: ['doctor'] } })
    .mockRejectedValueOnce(new Error('Network error'));
  const store = createSessionStore({
    readToken: async () => 'token',
    listen: () => () => {},
    verify,
  });
  const unsubscribe = store.subscribe(() => {});

  await vi.waitFor(() => expect(store.getSnapshot().status).toBe('ready'));
  const refresh = store.refresh();
  expect(store.getSnapshot()).toEqual({ status: 'loading' });
  await refresh;
  expect(store.getSnapshot()).toEqual({ status: 'error' });
  unsubscribe();
});

it('rechecks the current token before publishing a verified workspace', async () => {
  let token = 'old-token';
  const store = createSessionStore({
    readToken: async () => token,
    listen: () => () => {},
    verify: async issuedToken => {
      if (issuedToken === 'old-token') {
        token = 'new-token';
        return { status: 'ready', account: { userId: 'fixture-id', roles: ['doctor'] } };
      }
      return { status: 'ready', account: { userId: 'fixture-id', roles: ['patient'] } };
    },
  });
  const snapshots: AuthState[] = [];
  const unsubscribe = store.subscribe(() => snapshots.push(store.getSnapshot()));

  await vi.waitFor(() => expect(store.getSnapshot()).toEqual({ status: 'ready', account: { userId: 'fixture-id', roles: ['patient'] } }));
  expect(snapshots).not.toContainEqual({ status: 'ready', account: { userId: 'fixture-id', roles: ['doctor'] } });
  unsubscribe();
});

it('keeps an unmounted account route empty, even if a mutation finishes late', async () => {
  const verify = vi.fn<() => Promise<Verified>>().mockResolvedValue({ status: 'ready', account: { userId: 'fixture-id', roles: ['doctor'] } });
  const store = createSessionStore({ readToken: async () => 'token', listen: () => () => {}, verify });
  const unsubscribe = store.subscribe(() => {});
  await vi.waitFor(() => expect(store.getSnapshot().status).toBe('ready'));
  unsubscribe();

  await store.refresh();
  expect(verify).toHaveBeenCalledTimes(1);
  expect(store.getSnapshot()).toEqual({ status: 'loading' });
});

it('holds access closed while sign-out is pending', async () => {
  let notify = () => {};
  let token: string | null = 'token';
  const verify = vi.fn<() => Promise<Verified>>().mockResolvedValue({ status: 'ready', account: { userId: 'fixture-id', roles: ['doctor'] } });
  const store = createSessionStore({
    readToken: async () => token,
    listen: callback => { notify = callback; return () => {}; },
    verify,
  });
  const unsubscribe = store.subscribe(() => {});
  await vi.waitFor(() => expect(store.getSnapshot().status).toBe('ready'));

  store.beginSignOut();
  notify();
  await store.refresh();
  expect(store.getSnapshot()).toEqual({ status: 'loading', operation: 'sign-out' });
  expect(verify).toHaveBeenCalledTimes(1);
  store.finishSignOut(false);
  expect(store.getSnapshot()).toEqual({ status: 'error', operation: 'sign-out' });
  store.beginSignOut();
  token = null;
  store.finishSignOut(true);
  await vi.waitFor(() => expect(store.getSnapshot().status).toBe('signed-out'));
  unsubscribe();
});
