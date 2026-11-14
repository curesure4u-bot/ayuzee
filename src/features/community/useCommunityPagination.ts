import { useState } from 'react';
import type { CommunityCursor, Payload } from './model';

export function useCommunityPagination() {
  const [history, setHistory] = useState<CommunityCursor[]>([]);
  const cursor = history[history.length - 1] ?? null;
  const payload: Payload = cursor ? { after_id: cursor.id, after_created_at: cursor.createdAt } : {};
  return {
    cursor,
    payload,
    page: history.length + 1,
    previous: () => setHistory(previous => previous.slice(0, -1)),
    next: (value: CommunityCursor) => setHistory(previous => previous.length >= 999 ? previous : [...previous, value]),
  };
}
