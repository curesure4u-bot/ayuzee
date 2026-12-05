import { useEffect, useRef, useState } from 'react';

export function useClinicalQuery<T>(key: string, load: (signal: AbortSignal) => Promise<T>) {
  const [revision, setRevision] = useState(0);
  const loadRef = useRef(load);
  const [state, setState] = useState<{ key: string; revision: number; data?: T; error?: boolean }>();
  useEffect(() => { loadRef.current = load; }, [load]);
  useEffect(() => {
    const controller = new AbortController();
    void loadRef.current(controller.signal)
      .then(data => { if (!controller.signal.aborted) setState({ key, revision, data }); })
      .catch(() => { if (!controller.signal.aborted) setState({ key, revision, error: true }); });
    return () => controller.abort();
  }, [key, revision]);
  const current = state?.key === key && state.revision === revision ? state : undefined;
  return { data: current?.data, error: current?.error, loading: !current, refresh: () => setRevision(value => value + 1) };
}

export function useClinicalAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  async function run(operation: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try { await operation(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'The action could not be completed.'); }
    finally { lock.current = false; setBusy(false); }
  }
  return { busy, error, run };
}
