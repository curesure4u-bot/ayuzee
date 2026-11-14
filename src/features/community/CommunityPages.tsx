import type { CommunityCursor } from './model';
import type { useCommunityPagination } from './useCommunityPagination';

export function CommunityPageControls({ label, pages, nextCursor, onNavigate }: {
  label: string;
  pages: ReturnType<typeof useCommunityPagination>;
  nextCursor: CommunityCursor | null;
  onNavigate(): void;
}) {
  if (pages.page === 1 && !nextCursor) return null;
  return <nav aria-label={`${label} pages`} className="cp-pagination">
    <button className="cp-secondary" type="button" disabled={pages.page === 1} onClick={() => { onNavigate(); pages.previous(); }}>Previous {label}</button>
    <span aria-live="polite">Page {pages.page}</span>
    <button className="cp-secondary" type="button" disabled={!nextCursor || pages.page === 1000}
      onClick={() => { if (nextCursor) { onNavigate(); pages.next(nextCursor); } }}>Next {label}</button>
  </nav>;
}
