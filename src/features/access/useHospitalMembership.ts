import { useEffect, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAccountSession } from '../accounts/accountService';
import { authoritySource } from './authorityService';
const selections = new Map<string, string>();
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
// Multiple memberships require an explicit choice; roles and branches are never
// merged. Selection is keyed to the authenticated account revision.
export function useHospitalMembership() {
  const state = useAccountSession(), uid = state.session?.user.id;
  const context = `${uid ?? ''}:${state.revision}`;
  const selection = useSyncExternalStore(subscribe, () => selections.get(context), () => undefined);
  useEffect(() => { for (const key of selections.keys()) if (key !== context) selections.delete(key); }, [context]);
  const query = useQuery({ queryKey: ['account', 'hospital-memberships', uid, state.revision], enabled: Boolean(uid && state.account && !state.loading && !state.error), retry: false, gcTime: 0, queryFn: ({ signal }) => authoritySource.memberships(signal) });
  // Expiry must take effect in an open tab, without requiring a new route.
  const [now, setNow] = useState(Date.now);
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, []);
  const memberships = !state.loading && !state.error && !query.isError && !query.isFetching && uid ? (query.data ?? []).filter(item => Date.parse(item.expires_at) > now) : [];
  const selected = selection ? memberships.find(item => item.id === selection) : memberships.length === 1 ? memberships[0] : undefined;
  return { memberships, selected, loading: state.loading || query.isFetching, error: state.error || query.error, hasMore: query.data?.length === 100, select(id: string) { if (memberships.some(item => item.id === id)) { selections.set(context, id); listeners.forEach(listener => listener()); } }, retry: () => query.refetch() };
}
