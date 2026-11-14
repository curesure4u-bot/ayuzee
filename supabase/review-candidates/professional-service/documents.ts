// Framework-neutral local candidate. The caller supplies a verified Auth actor
// and a private object store; no credentials or hosted implementation are loaded.
export interface DocumentActor { userId: string; sessionId: string; aal?: 'aal1' | 'aal2' }
export interface PrivateDocuments {
  put(path: string, bytes: Uint8Array, mime: string): Promise<void>;
  remove(path: string): Promise<void>;
  receipt(input: { user_id: string; session_id: string; object_path: string; sha256: string; mime: string; bytes: number }): Promise<{ id: string }>;
}
export interface DocumentReceipt { object_path: string; sha256: string; mime: string; bytes: number }
export interface PrivateDocumentReader {
  authorize(input: { id: string; user_id: string; session_id: string; workspace: string; aal: string }): Promise<DocumentReceipt>;
  get(path: string): Promise<Uint8Array>;
}
// Proxy the bytes, rather than issuing a bearer URL which remains usable after
// role revocation. Both authorizations resolve current session/owner/delegation.
export function createDocumentDownloadHandler(deps: { authenticate(request: Request): Promise<DocumentActor | null>; documents: PrivateDocumentReader; enabled: boolean }) {
  return async (request: Request): Promise<Response> => {
    const failure = (status: number, code: string) => new Response(JSON.stringify({ code }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    if (!deps.enabled) return failure(503, 'FEATURE_PREVIEW');
    if (request.method !== 'GET') return failure(405, 'METHOD_NOT_ALLOWED');
    try {
      const actor = await deps.authenticate(request);
      if (!actor) return failure(401, 'UNAUTHORIZED');
      const url = new URL(request.url), id = url.searchParams.get('id'), workspace = url.searchParams.get('workspace');
      if (!id || !/^[a-f0-9-]{36}$/.test(id) || !workspace || [...url.searchParams.keys()].some(key => !['id', 'workspace'].includes(key))) return failure(400, 'INVALID_DOCUMENT');
      const input = { id, workspace, user_id: actor.userId, session_id: actor.sessionId, aal: actor.aal ?? 'aal1' };
      const receipt = await deps.documents.authorize(input);
      if (!['application/pdf', 'image/jpeg', 'image/png'].includes(receipt.mime) || receipt.bytes < 1 || receipt.bytes > maximum) return failure(404, 'DOCUMENT_UNAVAILABLE');
      const bytes = await deps.documents.get(receipt.object_path);
      const sha256 = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new Uint8Array(bytes).buffer))].map(byte => byte.toString(16).padStart(2, '0')).join('');
      if (bytes.length !== receipt.bytes || sha256 !== receipt.sha256 || !validSignature(bytes, receipt.mime)) return failure(404, 'DOCUMENT_UNAVAILABLE');
      const current = await deps.documents.authorize(input);
      if (current.object_path !== receipt.object_path || current.sha256 !== receipt.sha256 || current.bytes !== receipt.bytes || current.mime !== receipt.mime) return failure(404, 'DOCUMENT_UNAVAILABLE');
      const extension = receipt.mime === 'application/pdf' ? 'pdf' : receipt.mime === 'image/png' ? 'png' : 'jpg';
      return new Response(new Uint8Array(bytes).buffer, { headers: { 'Content-Type': receipt.mime, 'Content-Length': String(bytes.length), 'Content-Disposition': 'attachment; filename="supporting-document.' + extension + '"', 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "sandbox; default-src 'none'", 'Referrer-Policy': 'no-referrer' } });
    } catch { return failure(404, 'DOCUMENT_UNAVAILABLE'); }
  };
}
const maximum = 5242880;
function validSignature(bytes: Uint8Array, mime: string): boolean {
  return mime === 'application/pdf' ? new TextDecoder().decode(bytes.slice(0, 5)) === '%PDF-'
    : mime === 'image/png' ? [137, 80, 78, 71, 13, 10, 26, 10].every((byte, i) => bytes[i] === byte)
      : mime === 'image/jpeg' && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
}
export function createDocumentHandler(deps: { authenticate(request: Request): Promise<DocumentActor | null>; documents: PrivateDocuments; enabled: boolean }) {
  return async (request: Request): Promise<Response> => {
    const json = (value: unknown, status: number) => new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    if (!deps.enabled) return json({ code: 'FEATURE_PREVIEW' }, 503);
    if (request.method !== 'POST') return json({ code: 'METHOD_NOT_ALLOWED' }, 405);
    let path: string | undefined;
    try {
      const actor = await deps.authenticate(request);
      if (!actor || !/^[a-f0-9-]{36}$/.test(actor.userId) || !actor.sessionId) return json({ code: 'UNAUTHORIZED' }, 401);
      const mime = request.headers.get('Content-Type')?.split(';')[0] ?? '';
      if (!['application/pdf', 'image/png', 'image/jpeg'].includes(mime)) return json({ code: 'INVALID_DOCUMENT' }, 400);
      const reader = request.body?.getReader(); if (!reader) return json({ code: 'INVALID_DOCUMENT' }, 400);
      const chunks: Uint8Array[] = []; let size = 0;
      for (;;) { const part = await reader.read(); if (part.done) break; size += part.value.length; if (size > maximum) { await reader.cancel(); return json({ code: 'DOCUMENT_TOO_LARGE' }, 413); } chunks.push(part.value); }
      const bytes = new Uint8Array(size); let offset = 0; for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
      if (!size || !validSignature(bytes, mime)) return json({ code: 'INVALID_DOCUMENT' }, 400);
      path = actor.userId + '/' + crypto.randomUUID();
      const digest = await crypto.subtle.digest('SHA-256', bytes.buffer);
      const sha256 = [...new Uint8Array(digest)].map(byte => byte.toString(16).padStart(2, '0')).join('');
      await deps.documents.put(path, bytes, mime);
      const receipt = await deps.documents.receipt({ user_id: actor.userId, session_id: actor.sessionId, object_path: path, sha256, mime, bytes: size });
      return json({ id: receipt.id }, 201);
    } catch {
      if (path) { try { await deps.documents.remove(path); } catch { /* Orphan cleanup must be scheduled by the object-store adapter. */ } }
      return json({ code: 'UPLOAD_UNAVAILABLE' }, 503);
    }
  };
}
