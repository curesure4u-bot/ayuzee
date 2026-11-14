import { accountStore } from '../accounts/accountService';
const unavailable = (): never => { throw Object.assign(new Error('This historical rewards workflow is unavailable pending server-controlled migration.'), { code: 'FEATURE_PREVIEW' }); };
// Compatibility containment for historical callers. No financial request is
// issued, no success is fabricated, and Auth comes from the shared session.
export const legacyFinanceClient = Object.freeze({
  from: unavailable, rpc: unavailable,
  auth: Object.freeze({ getSession: async () => ({ data: { session: accountStore.getSnapshot().session }, error: null }) }),
});
