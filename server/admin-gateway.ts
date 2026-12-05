import { createRemoteJWKSet, decodeJwt, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { stagingUrl } from '../src/auth/config.ts';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const realms = /^https:\/\/[a-z0-9-]+\.cloudflareaccess\.com$/;
const rpcActions = new Set([
  'admin_overview', 'admin_product_save', 'admin_variant_save', 'admin_publish',
  'admin_batch_receive', 'admin_batch_adjust', 'admin_batch_status',
]);
type Json = Record<string, unknown>;
type Transport = typeof fetch;
type EnvReader = (name: string) => string | undefined;

export function isLoopback(host: string) {
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
}

const object = (v: unknown): Json => v && typeof v === 'object' && !Array.isArray(v) ? v as Json : {};
const email = (value: unknown) => typeof value === 'string' && /^[^\s@]+@[^\s@]+$/.test(value.trim()) ? value.trim().toLowerCase() : '';
const response = (status: number, error: string) => Response.json({ error }, { status, headers: { 'Cache-Control': 'no-store' } });

function accessConfig(env: EnvReader) {
  const issuer = env('ADMIN_ACCESS_ISSUER');
  const audience = env('ADMIN_ACCESS_AUDIENCE');
  const origin = env('ADMIN_ORIGIN');
  const approved = new Set((env('ADMIN_ALLOWED_EMAILS') ?? '').split(',').map(email).filter(Boolean));
  if (!issuer || !realms.test(issuer) || !audience || !/^[a-f0-9]{64}$/i.test(audience)
    || !origin || !/^https:\/\/[a-z0-9.-]+$/.test(origin) || !approved.size) return null;
  return { issuer, audience, origin, approved };
}

export function createAccessVerifier(env: EnvReader, testKey?: JWTVerifyGetKey) {
  const config = accessConfig(env);
  const key = config && (testKey ?? createRemoteJWKSet(new URL('/cdn-cgi/access/certs', config.issuer), {
    timeoutDuration: 5000, cooldownDuration: 15000,
  }));
  return async (request: Request) => {
    const value = request.headers.get('Cf-Access-Jwt-Assertion');
    if (!config || !key || new URL(request.url).origin !== config.origin || !value || value.length > 10000) return null;
    try {
      const { payload } = await jwtVerify(value, key, {
        issuer: config.issuer, audience: config.audience, algorithms: ['RS256'],
        requiredClaims: ['exp', 'iat', 'sub'],
      });
      const address = email(payload.email);
      return payload.type === 'app' && address && config.approved.has(address) ? address : null;
    } catch { return null; }
  };
}

function serviceConfig(env: EnvReader) {
  const url = env('VITE_SUPABASE_URL');
  const publishableKey = env('VITE_SUPABASE_PUBLISHABLE_KEY');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  if (url !== stagingUrl
    || !publishableKey?.startsWith('sb_publishable_') || !serviceKey || serviceKey === publishableKey) return null;
  return { url, publishableKey, serviceKey };
}

function asSession(token: string, user: Json, issuer: string) {
  const claim = decodeJwt(token);
  const sessions = typeof claim.session_id === 'string' && uuid.test(claim.session_id);
  const factors = Array.isArray(user.factors) ? user.factors.map(object) : [];
  const methods = Array.isArray(claim.amr) ? claim.amr : [];
  if (typeof user.id !== 'string' || !uuid.test(user.id) || claim.sub !== user.id || claim.iss !== issuer
    || claim.aal !== 'aal2' || claim.role !== 'authenticated' || !sessions
    || !user.email_confirmed_at || !email(user.email) || typeof claim.exp !== 'number' || claim.exp <= Date.now() / 1000
    || !methods.some(r => object(r).method === 'totp' || r === 'totp')
    || !factors.some(r => r.factor_type === 'totp' && r.status === 'verified')) return null;
  return { actor_user_id: user.id, actor_session_id: claim.session_id };
}

async function bodyOf(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const cap = 48 * 1024;
  const bytes = new Uint8Array(cap);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > cap) { await reader.cancel(); return null; }
      bytes.set(value, length);
      length += value.length;
    }
    return object(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes.subarray(0, length))));
  } catch { return null; }
  finally { reader.releaseLock(); }
}

function operation(body: Json) {
  if (body.action === 'overview') return { rpc: 'phase4_admin_overview', args: {} };
  if (body.action === 'pricing_queue') return { rpc: 'phase4_admin_price_queue', args: {} };
  if (body.action === 'pricing_decide' && typeof body.id === 'string' && uuid.test(body.id)
    && (body.decision === 'approve' || body.decision === 'reject') && typeof body.remarks === 'string'
    && body.remarks.trim().length >= 5 && body.remarks.length <= 800) {
    return { rpc: 'phase4_admin_price_decide', args: {
      proposal_id: body.id, decision: body.decision, reason: body.remarks.trim(),
    } };
  }
  if (body.action === 'store' && typeof body.operation === 'string' && rpcActions.has(body.operation)) {
    return { rpc: 'phase4_store_manage', args: { operation: body.operation, args: object(body.args) } };
  }
  const { id, kind, revision, source, remarks } = body;
  if (typeof id !== 'string' || !uuid.test(id) || (kind !== 'doctor' && kind !== 'therapist')) return null;
  const target = { practitioner_role: kind, practitioner_id: id };
  if (body.action === 'review') return { rpc: 'phase4_practitioner_review', args: target };
  if (typeof revision !== 'number' || !Number.isInteger(revision) || revision < 0 || revision > 2147483647) return null;
  const args = { ...target, expected_revision: revision };
  if (body.action === 'under_review') return { rpc: 'phase4_practitioner_start_review', args };
  if (body.action === 'secondary') return { rpc: 'phase4_practitioner_secondary_approval', args };
  if (body.action === 'verify' && (body.checkName === 'identity' || body.checkName === 'registration' || body.checkName === 'qualification')
    && typeof source === 'string' && source.trim().length >= 3 && source.length <= 150) {
    return { rpc: 'phase4_practitioner_evidence', args: { ...args, check_name: body.checkName, evidence_reference: source.trim() } };
  }
  if ((body.action === 'corrections' || body.action === 'approve' || body.action === 'reject')
    && typeof remarks === 'string' && remarks.trim().length >= 5 && remarks.length <= 800
    && typeof source === 'string' && source.length <= 150) {
    const reason = source.trim() ? `${remarks.trim()}\nReference: ${source.trim()}` : remarks.trim();
    if (body.action !== 'corrections') return {
      rpc: 'phase4_practitioner_decide', args: { ...args, decision: body.action, reason },
    };
    return { rpc: 'phase4_practitioner_request_correction', args: {
      ...args, reason,
    } };
  }
  return null;
}

export function createAdminGateway(env: EnvReader, mode: 'local' | 'protected', transport: Transport = fetch, key?: JWTVerifyGetKey) {
  const access = createAccessVerifier(env, key);
  const service = serviceConfig(env);
  return async (request: Request, next?: () => Promise<Response>): Promise<Response> => {
    const { pathname, origin, hostname } = new URL(request.url);
    const accessEmail = mode === 'protected' ? await access(request) : null;
    if (mode === 'protected' ? !accessEmail : !isLoopback(hostname)) return response(403, 'Administrative access required.');
    if (mode === 'protected' && !service) return response(503, 'Administrative access is unavailable.');
    if (pathname !== '/admin/api') {
      if (!next || (request.method !== 'GET' && request.method !== 'HEAD')) return response(404, 'Page unavailable.');
      const content = await next();
      const headers = new Headers(content.headers);
      headers.set('Cache-Control', 'private, no-store');
      headers.set('X-Robots-Tag', 'noindex, nofollow');
      headers.set('X-Content-Type-Options', 'nosniff');
      headers.set('X-Frame-Options', 'DENY');
      headers.set('Referrer-Policy', 'no-referrer');
      headers.set('Content-Security-Policy', `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'${service ? ' ' + service.url : ''}; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'`);
      return new Response(content.body, { status: content.status, statusText: content.statusText, headers });
    }
    if (request.method !== 'POST') return response(405, 'Method unavailable.');
    if (request.headers.get('Origin') !== origin || !/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type') ?? '')) {
      return response(403, 'Request origin is unavailable.');
    }
    if (!service) return response(503, 'Administrative data is unavailable.');
    const match = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9_.-]{1,10000})$/i);
    if (!match) return response(401, 'Sign in to continue.');
    const token = match[1];

    try {
      const issuer = service.url + '/auth/v1';
      // GoTrue verifies the signed user token. Only then read its session and assurance claims.
      const identity = await transport(issuer + '/user', {
        headers: { apikey: service.publishableKey, Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(8000), redirect: 'error', cache: 'no-store',
      });
      if (!identity.ok) return response(identity.status >= 500 ? 502 : 401, 'Session could not be verified.');
      const user = object(await identity.json());
      const actor = asSession(token, user, issuer);
      if (!actor || accessEmail && accessEmail !== email(user.email)) return response(403, 'Verified administrator access required.');
      const body = await bodyOf(request);
      const command = body && operation(body);
      if (!command) return response(400, 'Invalid administrative request.');
      const result = await transport(`${service.url}/rest/v1/rpc/${command.rpc}`, {
        method: 'POST', body: JSON.stringify({ ...command.args, ...actor }),
        headers: { apikey: service.serviceKey, Authorization: `Bearer ${service.serviceKey}`, 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000), redirect: 'error', cache: 'no-store',
      });
      if (!result.ok) {
        const failure = object(await result.json().catch(() => null));
        if (failure.code === '42501') return response(403, 'This operation is unavailable to your account.');
        if (failure.code === '40001' || failure.code === '23514') return response(409, 'The record changed. Reload it and try again.');
        if (failure.code === '22023' || failure.code === '22P02') return response(400, 'Review the details and try again.');
        return response(502, 'Administrative data is unavailable.');
      }
      const raw = await result.text();
      return new Response(raw || 'null', { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
    } catch { return response(502, 'The administrative request could not be completed.'); }
  };
}
