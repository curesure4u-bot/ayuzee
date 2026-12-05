import type { Workspace } from './roles';

export type AuthAccount = { userId: string; roles: Workspace[] };
export type TotpFactor = { id: string; name: string };
export type AuthState =
  | { status: 'loading'; operation?: 'sign-out' }
  | { status: 'signed-out' }
  | { status: 'unavailable' }
  | { status: 'error'; operation?: 'sign-out' }
  | { status: 'mfa'; factors: TotpFactor[] }
  | { status: 'ready'; account: AuthAccount };

type VerifiedState = Extract<AuthState, { status: 'mfa' | 'ready' }>;

interface SessionSource {
  readToken(): Promise<string | null>;
  listen(callback: () => void): () => void;
  verify(token: string): Promise<VerifiedState>;
}

const loading: AuthState = { status: 'loading' };
const unavailable: AuthState = { status: 'unavailable' };

export function createSessionStore(source: SessionSource | null) {
  let state = source ? loading : unavailable;
  let revision = 0;
  let suspended = false;
  let stop: (() => void) | undefined;
  const listeners = new Set<() => void>();

  function publish(next: AuthState) {
    state = next;
    listeners.forEach(listener => listener());
  }

  function active() {
    return listeners.size > 0 && !suspended;
  }

  async function refresh(ticket = ++revision) {
    if (!source || !active() || ticket !== revision) return;
    if (state.status !== 'signed-out' && state.status !== 'mfa') publish(loading);

    try {
      const token = await source.readToken();
      if (ticket !== revision) return;
      if (!token) {
        publish({ status: 'signed-out' });
        return;
      }

      const next = await source.verify(token);
      if (ticket !== revision) return;
      const currentToken = await source.readToken();
      if (ticket !== revision) return;
      if (currentToken !== token) {
        void refresh();
        return;
      }
      publish(next);
    } catch {
      if (ticket === revision) publish({ status: 'error' });
    }
  }

  function start() {
    if (!source) return;
    const unlisten = source.listen(() => {
      if (!active()) return;
      const ticket = ++revision;
      if (state.status === 'ready') publish(loading);
      // Auth notifications invalidate the snapshot. Read storage after the
      // callback returns, since cross-tab notifications can arrive late.
      window.setTimeout(() => void refresh(ticket), 0);
    });

    const onFocus = () => {
      if (state.status === 'ready') void refresh();
    };
    window.addEventListener('focus', onFocus);
    void refresh();

    return () => {
      revision++;
      unlisten();
      window.removeEventListener('focus', onFocus);
      state = loading;
    };
  }

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      if (listeners.size === 1) stop = start();
      return () => {
        listeners.delete(listener);
        if (!listeners.size) stop?.();
      };
    },
    refresh: () => refresh(),
    beginSignOut() {
      suspended = true;
      revision++;
      publish({ status: 'loading', operation: 'sign-out' });
    },
    finishSignOut(succeeded: boolean) {
      suspended = false;
      if (!listeners.size) return;
      if (succeeded) void refresh();
      else publish({ status: 'error', operation: 'sign-out' });
    },
  };
}
