const projectOrigin = 'https://abodohnwfcfpduvnighr.supabase.co';
const provider = 'razorpay_test';
const apiOrigin = 'https://api.razorpay.com/v1';
const referencePrefix = 'av2_';
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const linkId = /^plink_[A-Za-z0-9]+$/;
const orderId = /^order_[A-Za-z0-9]+$/;
const paymentId = /^pay_[A-Za-z0-9]+$/;

type Json = Record<string, unknown>;
type Env = (name: string) => string | undefined;
type Transport = typeof fetch;

class RequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

function object(value: unknown): Json {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Json : {};
}

function matches(value: unknown, pattern: RegExp): value is string {
  return typeof value === 'string' && pattern.test(value);
}

function amount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function hostedLink(value: unknown) {
  if (!matches(value, /^https:\/\/rzp\.io\/(?:i|r|rzp)\/[A-Za-z0-9_-]+$/)) {
    throw new RequestError(502, 'The test provider returned an invalid link.');
  }
  return value;
}

export function readConfig(env: Env) {
  const keyId = env('RAZORPAY_TEST_KEY_ID');
  const keySecret = env('RAZORPAY_TEST_KEY_SECRET');
  const signingSecret = env('RAZORPAY_TEST_WEBHOOK_SECRET');
  const serviceKey = env('SUPABASE_SERVICE_ROLE_KEY');
  const publicKey = env('SUPABASE_ANON_KEY');
  const appOrigin = env('AYUZEE_STORE_TEST_ORIGIN');
  if (env('AYUZEE_STORE_TEST_PAYMENTS') !== 'true' || env('SUPABASE_URL') !== projectOrigin
    || !matches(keyId, /^rzp_test_[A-Za-z0-9]+$/) || !keySecret || !signingSecret || keySecret === signingSecret
    || !serviceKey || !publicKey || serviceKey === publicKey
    || !matches(appOrigin, /^http:\/\/(?:localhost|127\.0\.0\.1):[1-9][0-9]{0,4}$/)) return;
  return { keyId, keySecret, signingSecret, serviceKey, publicKey, appOrigin };
}

type Config = NonNullable<ReturnType<typeof readConfig>>;

async function readBody(request: Request, limit: number) {
  const reader = request.body?.getReader();
  if (!reader) throw new RequestError(400, 'Request body required.');
  const bytes = new Uint8Array(limit);
  let length = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (length + value.length > limit) {
        await reader.cancel();
        throw new RequestError(413, 'Request body too large.');
      }
      bytes.set(value, length);
      length += value.length;
    }
  } finally { reader.releaseLock(); }
  return bytes.slice(0, length);
}

function decode(bytes: Uint8Array<ArrayBuffer>) {
  try { return object(JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))); }
  catch { throw new RequestError(400, 'Invalid JSON.'); }
}

async function verifyWebhook(body: Uint8Array<ArrayBuffer>, signature: string | null, secret: string) {
  if (!matches(signature, /^[a-f0-9]{64}$/i)) return false;
  const bytes = Uint8Array.from(signature.match(/.{2}/g)!, value => Number.parseInt(value, 16));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  return crypto.subtle.verify('HMAC', key, bytes, body);
}

function createServices(config: Config, transport: Transport) {
  async function rpc(name: string, args: Json, userToken?: string) {
    const key = userToken ? config.publicKey : config.serviceKey;
    const response = await transport(`${projectOrigin}/rest/v1/rpc/phase3_store_${name}`, {
      method: 'POST',
      headers: { apikey: key, Authorization: userToken ?? `Bearer ${key}`, 'Content-Type': 'application/json' },
      redirect: 'error',
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      const error = object(await response.json().catch(() => null));
      if (userToken && (response.status === 401 || response.status === 403 || error.code === '42501')) {
        throw new RequestError(403, 'Sign in with a Store customer account.');
      }
      if (userToken && (error.code === '23514' || error.code === '22023')) {
        throw new RequestError(409, 'Review your checkout details or check your existing orders.');
      }
      throw new RequestError(502, 'The Store payment record could not be updated.');
    }
    return response.json() as Promise<unknown>;
  }

  async function razorpay(path: string, body?: Json) {
    const response = await transport(`${apiOrigin}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Basic ${btoa(`${config.keyId}:${config.keySecret}`)}`,
        'Content-Type': 'application/json',
      },
      redirect: 'error',
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new RequestError(502, 'The test payment provider is temporarily unavailable.');
    return object(await response.json());
  }

  async function findLink(reference: string) {
    const result = await razorpay(`/payment_links?reference_id=${encodeURIComponent(reference)}`);
    // The test provider can use an empty collection for a reference that has no link.
    if (!Array.isArray(result.payment_links)) throw new RequestError(502, 'The test provider returned an invalid link list.');
    const links = result.payment_links.map(object);
    if (links.length > 1 || links.some(link => link.reference_id !== reference)) {
      throw new RequestError(502, 'The test provider returned conflicting links.');
    }
    return links[0];
  }

  return { razorpay, rpc, findLink };
}

type Services = ReturnType<typeof createServices>;

async function checkout(request: Request, config: Config, services: Services, now: () => number) {
  const userToken = request.headers.get('Authorization');
  if (!matches(userToken, /^Bearer [\w.-]+$/i)) throw new RequestError(401, 'Sign in to continue.');
  const body = decode(await readBody(request, 2048));

  let order: Json;
  if (body.action === 'start' && matches(body.addressId, uuid) && matches(body.idempotencyKey, uuid)
    && matches(body.quoteToken, /^[0-9a-f]{32}$/)) {
    order = object(await services.rpc('test_reserve', {
      address_id: body.addressId, idempotency_key: body.idempotencyKey, quote_token: body.quoteToken,
    }, userToken));
  } else if (body.action === 'resume' && matches(body.orderId, uuid)) {
    const records = await services.rpc('orders', { order_id: body.orderId }, userToken);
    order = object(Array.isArray(records) ? records[0] : undefined);
    if (order.id !== body.orderId) throw new RequestError(404, 'This order is unavailable.');
  } else {
    throw new RequestError(400, 'Invalid checkout details.');
  }

  const { id, status, totalMinor, currency, expiresAt } = order;
  if (!matches(id, uuid)) throw new RequestError(502, 'The Store returned an invalid order.');
  const reference = referencePrefix + id;
  const statusUrl = `${config.appOrigin}/store/orders/${id}/confirmation`;
  if (status !== 'pending_payment') return { orderId: id };

  const expires = typeof expiresAt === 'string' ? Math.floor(Date.parse(expiresAt) / 1000) : NaN;
  if (!Number.isFinite(expires) || expires <= Math.ceil(now() / 1000) || !amount(totalMinor) || totalMinor < 100 || currency !== 'INR') {
    throw new RequestError(409, 'This order is unavailable for test payment. Check your order history.');
  }

  let link = await services.findLink(reference);
  if (!link) {
    // The provider requires 15 minutes of remaining life. Keep the link at or before the stock hold expiry.
    if (expires <= Math.ceil(now() / 1000) + 15 * 60) {
      throw new RequestError(409, 'This stock hold is too short for a new test payment link.');
    }
    try {
      link = await services.razorpay('/payment_links', {
        reference_id: reference, amount: totalMinor, currency, expire_by: expires, accept_partial: false,
        callback_url: statusUrl, callback_method: 'get', description: 'Ayuzee Store test order',
        notify: { sms: false, email: false }, reminder_enable: false,
      });
    } catch (error) {
      // A timeout or competing request can create the unique link before its response reaches us.
      link = await services.findLink(reference);
      if (!link) throw error;
    }
  }

  if (link.reference_id !== reference || !matches(link.id, linkId) || link.amount !== totalMinor
    || link.currency !== currency || link.expire_by !== expires || link.accept_partial !== false
    || link.callback_url !== statusUrl || link.callback_method !== 'get') {
    throw new RequestError(502, 'The test payment link did not match the Store order.');
  }
  if (link.status === 'paid') return { orderId: id };
  if (link.status !== 'created' || expires <= Math.ceil(now() / 1000)) {
    throw new RequestError(409, 'This test payment link is unavailable. Check your order history.');
  }
  const url = hostedLink(link.short_url);
  await services.rpc('register_payment', {
    order_id: id, provider_name: provider, provider_order_reference: link.id,
    amount_minor: totalMinor, currency_code: currency,
  });

  return { orderId: id, url };
}

async function webhook(request: Request, config: Config, services: Services) {
  const body = await readBody(request, 64 * 1024);
  if (!await verifyWebhook(body, request.headers.get('x-razorpay-signature'), config.signingSecret)) {
    throw new RequestError(401, 'Invalid webhook signature.');
  }

  const event = decode(body);
  if (event.event !== 'payment_link.paid') return { ignored: true };

  const payload = object(event.payload);
  const signedLink = object(object(payload.payment_link).entity);
  const signedPayment = object(object(payload.payment).entity);
  // Continue handling outstanding links even if the local browser origin changes.
  const reference = signedLink.reference_id;
  if (typeof reference !== 'string' || !reference.startsWith(referencePrefix)) return { ignored: true };

  const eventId = request.headers.get('x-razorpay-event-id');
  if (!matches(eventId, /^[\w.-]{1,200}$/) || !matches(signedLink.id, linkId)
    || !uuid.test(reference.slice(referencePrefix.length)) || !matches(signedPayment.id, paymentId)) {
    throw new RequestError(400, 'Invalid payment event references.');
  }
  const [link, payment] = await Promise.all([
    services.razorpay(`/payment_links/${signedLink.id}`),
    services.razorpay(`/payments/${signedPayment.id}`),
  ]);
  const linkPayments = Array.isArray(link.payments) ? link.payments.map(object) : [];
  if (link.id !== signedLink.id || link.reference_id !== signedLink.reference_id || link.callback_url !== signedLink.callback_url
    || link.status !== 'paid' || link.accept_partial !== false || !matches(link.order_id, orderId)
    || payment.id !== signedPayment.id || payment.order_id !== link.order_id || payment.status !== 'captured'
    || payment.captured !== true || !amount(payment.amount) || !matches(payment.currency, /^[A-Z]{3}$/)
    || !linkPayments.some(item => item.payment_id === payment.id && item.status === 'captured')) {
    throw new RequestError(502, 'The payment provider records could not be verified.');
  }

  await services.rpc('record_capture', {
    provider_name: provider, provider_order_reference: link.id, provider_capture_reference: payment.id,
    provider_event_reference: eventId, amount_minor: payment.amount, currency_code: payment.currency,
  });
  return { received: true };
}

export function createStorePaymentsHandler(env: Env, transport = fetch, now = Date.now) {
  const config = readConfig(env);
  const services = config && createServices(config, transport);
  return async (request: Request) => {
    const origin = request.headers.get('Origin');
    const fromApp = !!config && origin === config.appOrigin;
    const headers = new Headers({ 'Cache-Control': 'no-store', Vary: 'Origin' });
    if (fromApp) {
      headers.set('Access-Control-Allow-Origin', config.appOrigin);
      headers.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
      headers.set('Access-Control-Allow-Headers', 'authorization, apikey, content-type, x-client-info');
    }
    const respond = (data: Json, status = 200) => Response.json(data, { status, headers });
    if (!config || !services) return respond({ error: 'Test payments are disabled.' }, 503);
    if (request.method === 'OPTIONS' && fromApp) return new Response(null, { status: 204, headers });
    if (request.method !== 'POST') return respond({ error: 'Method not allowed.' }, 405);
    try {
      if (request.headers.has('x-razorpay-signature')) return respond(await webhook(request, config, services));
      if (!fromApp) return respond({ error: 'Origin is unavailable for test checkout.' }, 403);
      return respond(await checkout(request, config, services, now));
    } catch (error) {
      if (error instanceof RequestError) return respond({ error: error.message }, error.status);
      return respond({ error: 'The test payment request could not be completed. Check your order history and retry.' }, 502);
    }
  };
}
