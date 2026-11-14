import { useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { roleLabels } from '../access/roles';
import type { Application, Decision, ProfileSource } from './model';
import './profiles.css';
export function ProfessionalReview({ source, contextKey, business = false }: { source: ProfileSource; contextKey: string; business?: boolean }) {
  const categories = business ? ['provider', 'venue_owner', 'manufacturer'] as const : ['doctor', 'student', 'therapist'] as const;
  const [category, setCategory] = useState<(typeof categories)[number]>(categories[0]); const [page, setPage] = useState(1);
  const queue = useQuery({ queryKey: ['professional-review', contextKey, category, page], queryFn: ({ signal }) => source.queue(category, page, signal), retry: false, gcTime: 0 });
  return <section className="profile-panel"><h2>Professional applications</h2><p>Review only your explicitly delegated categories. Check the relevant issuing authority and record the evidence before approving.</p>
    <label>Application category<select value={category} onChange={event => { setCategory(event.target.value as typeof category); setPage(1); }}>{categories.map(value => <option key={value} value={value}>{roleLabels[value]}</option>)}</select></label>
    {queue.isFetching ? <p role="status">Checking review access and loading applications…</p> : queue.isError ? <div role="alert"><p>These applications could not be accessed. Reviewer delegation may be missing or expired.</p><button onClick={() => { void queue.refetch(); }}>Retry review queue</button></div> : queue.data && <>
      {queue.data.length === 0 ? <p>No applications are available on this page.</p> : queue.data.map(item => <ReviewDecision key={item.id + ':' + item.revision} application={item} source={source} refresh={async () => { await queue.refetch(); }} />)}
      <nav aria-label="Review queue pages"><button disabled={page === 1} onClick={() => setPage(value => value - 1)}>Previous page</button><span>Page {page}</span><button disabled={queue.data.length < 20 || page === 1000} onClick={() => setPage(value => value + 1)}>Next page</button></nav>
    </>}
  </section>;
}
function ReviewDecision({ application, source, refresh }: { application: Application; source: ProfileSource; refresh(): Promise<void> }) {
  const [outcome, setOutcome] = useState<Decision['outcome']>(application.status === 'approved' || application.status === 'approval_pending' ? 'suspend' : 'reject');
  const [reason, setReason] = useState(''), [checked, setChecked] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const [downloading, setDownloading] = useState(false);
  async function download() {
    if (downloading) return; setDownloading(true); setError('');
    try {
      const file = await source.document(application.document_id);
      const url = URL.createObjectURL(file), link = document.createElement('a');
      link.href = url; link.download = 'supporting-document.' + (file.type === 'application/pdf' ? 'pdf' : file.type === 'image/png' ? 'png' : 'jpg');
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch { setError('The private document could not be accessed. Review access may have changed.'); }
    finally { setDownloading(false); }
  }
  const actionable = ['submitted', 'approved', 'approval_pending'].includes(application.status);
  async function decide(event: FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setError('');
    try { await source.decide({ id: application.id, revision: application.revision, outcome, reason, registry_checked: checked }); await refresh(); }
    catch (failure) { setError(failure instanceof Error ? failure.message : 'The decision could not be recorded. Reload before retrying.'); } finally { setBusy(false); }
  }
  return <article className="profile-review-card"><h3>{application.full_name}</h3><p>Status: {application.status.replace(/_/g, ' ')}</p>
    <dl><dt>Reference</dt><dd>{application.credential_reference}</dd><dt>Issuer</dt><dd>{application.issuer}</dd><dt>Qualification</dt><dd>{application.qualification}</dd></dl>
    <p>Supporting documents require current private access. A document identifier is not proof of registration.</p>
    <button type="button" disabled={downloading} onClick={() => { void download(); }}>{downloading ? 'Checking document access…' : 'Download supporting document'}</button>
    {actionable && <form onSubmit={decide}><fieldset disabled={busy}><legend>Record reviewed decision</legend>
      <label>Decision<select value={outcome} onChange={event => setOutcome(event.target.value as Decision['outcome'])}>{application.status === 'submitted' ? <><option value="reject">Reject</option><option value="approve">Approve after verification</option></> : <option value="suspend">Suspend access</option>}</select></label>
      <label>Review reason and evidence<textarea value={reason} minLength={10} maxLength={1000} required onChange={event => setReason(event.target.value)} /></label>
      <label className="profile-check"><input type="checkbox" checked={checked} required={outcome === 'approve'} onChange={event => setChecked(event.target.checked)} />I checked the appropriate issuing authority and supporting evidence</label>
      <p>Approval is recorded first; access becomes active only after the trusted activation worker completes.</p><button type="submit">{busy ? 'Recording…' : 'Record decision'}</button>
    </fieldset></form>}{error && <p role="alert">{error}</p>}
  </article>;
}
