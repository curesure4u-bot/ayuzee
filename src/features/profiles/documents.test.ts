// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { createDocumentHandler } from '../../../supabase/review-candidates/professional-service/documents';
const userId = '50000000-0000-4000-8000-000000000001';
const receiptId = '50000000-0000-4000-8000-000000000002';
function setup(enabled = true) {
  const authenticate = vi.fn().mockResolvedValue({ userId, sessionId: 'synthetic-session' });
  const documents = { put: vi.fn(), remove: vi.fn(), receipt: vi.fn().mockResolvedValue({ id: receiptId }) };
  return { authenticate, documents, handler: createDocumentHandler({ enabled, authenticate, documents }) };
}
const request = (body: string | Uint8Array = '%PDF-1.4 synthetic', mime = 'application/pdf') => new Request('http://fixture.invalid/documents', { method: 'POST', headers: { 'Content-Type': mime }, body: typeof body === 'string' ? body : new Uint8Array(body).buffer });
describe('private professional upload boundary', () => {
  it('fails before authentication, bytes or provider access when disabled', async () => {
    const { handler, authenticate, documents } = setup(false); expect((await handler(request())).status).toBe(503); expect(authenticate).not.toHaveBeenCalled(); expect(documents.put).not.toHaveBeenCalled();
  });
  it('requires a verified actor and rejects unapproved types and spoofed signatures', async () => {
    const { handler, authenticate, documents } = setup(); authenticate.mockResolvedValueOnce(null); expect((await handler(request())).status).toBe(401);
    expect((await handler(request('executable', 'text/html'))).status).toBe(400);
    expect((await handler(request('fake pdf'))).status).toBe(400); expect(documents.put).not.toHaveBeenCalled();
  });
  it('enforces actual streamed size even without a trustworthy length header', async () => {
    const { handler, documents } = setup(); expect((await handler(request(new Uint8Array(5242881)))).status).toBe(413); expect(documents.put).not.toHaveBeenCalled();
  });
  it('creates an owner-bound random path and measured receipt without returning paths', async () => {
    const { handler, documents } = setup(); const response = await handler(request()); expect(response.status).toBe(201); expect(await response.json()).toEqual({ id: receiptId });
    expect(documents.put.mock.calls[0][0]).toMatch(new RegExp('^' + userId + '/[a-f0-9-]{36}$'));
    expect(documents.receipt).toHaveBeenCalledWith(expect.objectContaining({ user_id: userId, mime: 'application/pdf', bytes: 18, sha256: expect.stringMatching(/^[a-f0-9]{64}$/) }));
  });
  it('attempts private object cleanup after persistence failure and masks details', async () => {
    const { handler, documents } = setup(); documents.receipt.mockRejectedValueOnce(Error('PRIVATE_CREDENTIAL_AND_SQL'));
    const r = await handler(request()); expect(r.status).toBe(503); expect(await r.text()).not.toContain('PRIVATE_CREDENTIAL_AND_SQL'); expect(documents.remove).toHaveBeenCalledWith(documents.put.mock.calls[0][0]);
  });
});
