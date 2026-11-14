// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createHash } from 'node:crypto';
import { createDocumentDownloadHandler } from '../../../supabase/review-candidates/professional-service/documents';
const bytes = new TextEncoder().encode('%PDF-1.4 synthetic');
const receipt = { object_path: 'private-owner/random', sha256: createHash('sha256').update(bytes).digest('hex'), mime: 'application/pdf', bytes: bytes.length };
function setup(enabled = true) {
  const authenticate = vi.fn().mockResolvedValue({ userId: '50000000-0000-4000-8000-000000000001', sessionId: 'verified-session', aal: 'aal2' });
  const documents = { authorize: vi.fn().mockResolvedValue(receipt), get: vi.fn().mockResolvedValue(bytes) };
  const handler = createDocumentDownloadHandler({ enabled, authenticate, documents });
  const request = () => new Request('http://fixture.invalid/document?id=50000000-0000-4000-8000-000000000002&workspace=doctor_admin');
  return { authenticate, documents, handler, request };
}
describe('private supporting-document downloads', () => {
  it('does no authentication or storage work when disabled', async () => { const t = setup(false); expect((await t.handler(t.request())).status).toBe(503); expect(t.authenticate).not.toHaveBeenCalled(); expect(t.documents.get).not.toHaveBeenCalled(); });
  it('denies anonymous, foreign and expired authority without disclosing paths', async () => {
    const t = setup(); t.authenticate.mockResolvedValueOnce(null); expect((await t.handler(t.request())).status).toBe(401);
    t.documents.authorize.mockRejectedValueOnce(Error('PRIVATE_SQL_OR_PATH')); const r = await t.handler(t.request()); expect(r.status).toBe(404); expect(await r.text()).not.toContain('PRIVATE_SQL_OR_PATH'); expect(t.documents.get).not.toHaveBeenCalled();
  });
  it('reauthorizes after storage latency and denies access revoked in flight', async () => { const t = setup(); t.documents.authorize.mockResolvedValueOnce(receipt).mockRejectedValueOnce(Error('revoked')); expect((await t.handler(t.request())).status).toBe(404); expect(t.documents.authorize).toHaveBeenCalledTimes(2); });
  it('rejects a corrupted object rather than delivering substituted bytes', async () => { const t = setup(); t.documents.get.mockResolvedValueOnce(new TextEncoder().encode('%PDF-other')); expect((await t.handler(t.request())).status).toBe(404); });
  it('returns a no-cache attachment without a public URL or storage path', async () => { const t = setup(); const r = await t.handler(t.request()); expect(r.status).toBe(200); expect(await r.text()).toBe('%PDF-1.4 synthetic'); expect(r.headers.get('Content-Disposition')).toContain('attachment'); expect(r.headers.get('Cache-Control')).toContain('no-store'); expect(r.headers.get('X-Content-Type-Options')).toBe('nosniff'); expect(t.documents.authorize).toHaveBeenCalledWith(expect.objectContaining({ workspace: 'doctor_admin', aal: 'aal2' })); });
  it('does not accept a client-supplied owner, role override or arbitrary path', async () => { const t = setup(); const r = await t.handler(new Request(t.request().url + '&user_id=foreign')); expect(r.status).toBe(400); expect(t.documents.authorize).not.toHaveBeenCalled(); });
});
