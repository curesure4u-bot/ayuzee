import type { DocumentActor } from './documents';
// The SDK verifies signature/expiry (and uses Auth.getUser for symmetric tokens).
// Never replace getClaims with a browser-controlled decode or user_metadata.
export interface ClaimsVerifier { getClaims(token: string): Promise<{ data: { claims: Record<string, unknown> } | null; error: unknown }> }
export function documentAuthenticator(verifier: ClaimsVerifier, expectedIssuer: string) {
  return async (request: Request): Promise<DocumentActor | null> => {
    const match = /^Bearer ([^\s]+)$/i.exec(request.headers.get('Authorization') ?? '');
    if (!match) return null;
    const result = await verifier.getClaims(match[1]);
    const claims = result.data?.claims;
    if (result.error || !claims || claims.iss !== expectedIssuer || claims.role !== 'authenticated' || claims.is_anonymous === true || typeof claims.exp !== 'number' || claims.exp * 1000 <= Date.now() || !(claims.aud === 'authenticated' || Array.isArray(claims.aud) && claims.aud.includes('authenticated')) || typeof claims.sub !== 'string' || !/^[a-f0-9-]{36}$/.test(claims.sub) || typeof claims.session_id !== 'string' || !/^[a-f0-9-]{36}$/.test(claims.session_id)) return null;
    return { userId: claims.sub, sessionId: claims.session_id, aal: claims.aal === 'aal2' ? 'aal2' : 'aal1' };
  };
}
