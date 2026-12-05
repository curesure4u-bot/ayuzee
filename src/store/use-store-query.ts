import { useEffect, useRef, useState } from 'react';

export function useStoreQuery<T>(key: string | undefined, load: (signal: AbortSignal) => Promise<T>) {
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState<{ key: string; revision: number; data?: T; error?: boolean }>();
  const loader = useRef(load);
  useEffect(() => { loader.current = load; }, [load]);
  useEffect(() => {
    if (!key) return;
    const request = new AbortController();
    void loader.current(request.signal).then(data => {
      if (!request.signal.aborted) setResult({ key, revision, data });
    }).catch(() => {
      if (!request.signal.aborted) setResult({ key, revision, error: true });
    });
    return () => request.abort();
  }, [key, revision]);

  const current = result?.key === key && result?.revision === revision ? result : undefined;
  return {
    data: current?.data, error: !!current?.error, loading: !!key && !current,
    retry: () => setRevision(value => value + 1),
  };
}
