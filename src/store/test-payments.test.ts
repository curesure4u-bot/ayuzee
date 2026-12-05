import { describe, expect, it, vi } from 'vitest';
import { createStorePaymentsHandler } from '../../supabase/functions/store-test-payments/handler';

const origin = 'http://127.0.0.1:4200';
const orderId = '1b199d81-d617-4f34-928a-0f063226e094';
const addressId = 'ae8ed3e8-963a-4901-a9a8-bc8bb0ef7c86';
const checkoutKey = 'f5269f7d-7eb6-4e4c-9d53-05bedc602d80';
const token = 'a'.repeat(32);
const time = Date.parse('2026-12-04T04:00:00Z');
const expiresAt = new Date(time + 30 * 60000).toISOString();
const appOrder = { id: orderId, status: 'pending_payment', totalMinor: 12345, currency: 'INR', expiresAt };
const returnUrl = `${origin}/store/orders/${orderId}/confirmation`;
const referenceId = `av2_${orderId}`;
const providerLink = {
  id: 'plink_TestOnly', reference_id: referenceId, amount: 12345, currency: 'INR', accept_partial: false,
  short_url: 'https://rzp.io/rzp/test123', status: 'created', expire_by: Date.parse(expiresAt) / 1000,
  callback_url: returnUrl, callback_method: 'get',
};
const capturedLink = {
  ...providerLink, status: 'paid', order_id: 'order_TestOnly',
  payments: [{ payment_id: 'pay_TestOnly', status: 'captured' }],
};
const capturedPayment = {
  id: 'pay_TestOnly', order_id: 'order_TestOnly', captured: true, status: 'captured', currency: 'INR', amount: 12345,
};

const env: Record<string, string | undefined> = {
  AYUZEE_STORE_TEST_PAYMENTS: 'true', SUPABASE_URL: 'https://abodohnwfcfpduvnighr.supabase.co',
  AYUZEE_STORE_TEST_ORIGIN: origin, SUPABASE_ANON_KEY: 'public-test-key', SUPABASE_SERVICE_ROLE_KEY: 'service-test-key',
  RAZORPAY_TEST_KEY_ID: 'rzp_test_Fixture', RAZORPAY_TEST_KEY_SECRET: 'test-account-secret',
  RAZORPAY_TEST_WEBHOOK_SECRET: 'test-webhook-secret',
};
const endpoint = 'https://abodohnwfcfpduvnighr.supabase.co/functions/v1/store-test-payments';

const start = { action: 'start', addressId, idempotencyKey: checkoutKey, quoteToken: token };
function userRequest(body: object = start, from = origin, authorization = 'Bearer user-token') {
  return new Request(endpoint, { method: 'POST', body: JSON.stringify(body), headers: { Origin: from, Authorization: authorization } });
}

async function paidEvent({ signed = true, event = 'payment_link.paid', reference = referenceId } = {}) {
  // Whitespace is deliberate so signature verification must use the original body.
  const body = '  ' + JSON.stringify({
    event, payload: {
      payment_link: { entity: { id: capturedLink.id, reference_id: reference, callback_url: returnUrl } },
      payment: { entity: { id: capturedPayment.id, amount: 1 } },
    },
  });
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(env.RAZORPAY_TEST_WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signed ? body : body.trim())));
  return new Request(endpoint, { method: 'POST', body, headers: {
    'x-razorpay-event-id': 'evt_TestOnly',
    'x-razorpay-signature': Array.from(signature, byte => byte.toString(16).padStart(2, '0')).join(''),
  } });
}

function setup(responses: Record<string, unknown> = {}, overrides: typeof env = {}) {
  const fixtures: Record<string, unknown> = {
    'POST /rest/v1/rpc/phase3_store_test_reserve': appOrder,
    'POST /rest/v1/rpc/phase3_store_orders': [appOrder],
    'POST /rest/v1/rpc/phase3_store_register_payment': 'attempt-id',
    'POST /rest/v1/rpc/phase3_store_record_capture': { status: 'applied' },
    'GET /v1/payment_links': { payment_links: [] },
    'POST /v1/payment_links': providerLink,
    'GET /v1/payment_links/plink_TestOnly': capturedLink,
    'GET /v1/payments/pay_TestOnly': capturedPayment,
    ...responses,
  };
  const transport = vi.fn<typeof fetch>(async (input, init) => {
    const request = new URL(String(input));
    const match = fixtures[`${init?.method} ${request.pathname}`];
    if (typeof match === 'function') return match();
    if (match instanceof Response) return match;
    if (match === undefined) throw new Error('Unexpected network request');
    return Response.json(match);
  });
  return { transport, handle: createStorePaymentsHandler(name => ({ ...env, ...overrides })[name], transport, () => time) };
}

describe('Store test payment Edge Function', () => {
  it.each([
    { AYUZEE_STORE_TEST_PAYMENTS: undefined },
    { SUPABASE_URL: 'https://example.com' },
    { RAZORPAY_TEST_KEY_ID: 'rzp_live_Fixture' },
    { AYUZEE_STORE_TEST_ORIGIN: 'https://ayuzee.com' },
    { RAZORPAY_TEST_WEBHOOK_SECRET: undefined },
  ])('fails closed with unavailable or unsafe configuration (%o)', async config => {
    const { handle, transport } = setup({}, config);
    expect((await handle(userRequest())).status).toBe(503);
    expect(transport).not.toHaveBeenCalled();
  });

  it('requires the configured browser origin and a user token', async () => {
    const { handle, transport } = setup();
    expect((await handle(userRequest(start, 'https://ayuzee.com'))).status).toBe(403);
    expect((await handle(userRequest(start, origin, ''))).status).toBe(401);
    expect(transport).not.toHaveBeenCalled();
  });

  it('reserves as the customer and registers a provider link using only the database order', async () => {
    const { handle, transport } = setup();
    const response = await handle(userRequest({ ...start, amount: 1, currency: 'USD', callbackUrl: 'https://example.com' }));
    expect(await response.json()).toEqual({ orderId, url: providerLink.short_url });
    expect(response.headers.get('Access-Control-Allow-Origin')).toBe(origin);
    const [reserve, lookup, create, register] = transport.mock.calls;
    expect(reserve[1]?.headers).toMatchObject({ Authorization: 'Bearer user-token', apikey: 'public-test-key' });
    expect(JSON.parse(String(reserve[1]?.body))).toEqual({ address_id: addressId, idempotency_key: checkoutKey, quote_token: token });
    expect(new URL(String(lookup[0])).searchParams.get('reference_id')).toBe(referenceId);
    expect(JSON.parse(String(create[1]?.body))).toMatchObject({
      reference_id: referenceId, amount: appOrder.totalMinor, currency: 'INR', accept_partial: false,
      expire_by: providerLink.expire_by, callback_url: returnUrl, notify: { sms: false, email: false },
    });
    expect(JSON.parse(String(create[1]?.body))).not.toHaveProperty('customer');
    expect(register[1]?.headers).toMatchObject({ Authorization: 'Bearer service-test-key', apikey: 'service-test-key' });
    expect(JSON.parse(String(register[1]?.body))).toMatchObject({ order_id: orderId, provider_name: 'razorpay_test', provider_order_reference: providerLink.id });
  });

  it('recovers the unique payment link after an ambiguous create response', async () => {
    let lookups = 0;
    const { handle, transport } = setup({
      'GET /v1/payment_links': () => Response.json({ payment_links: lookups++ ? [providerLink] : [] }),
      'POST /v1/payment_links': new Response(null, { status: 502 }),
    });
    expect((await handle(userRequest())).status).toBe(200);
    expect(lookups).toBe(2);
    expect(transport.mock.calls.filter(([url, init]) => String(url).endsWith('/payment_links') && init?.method === 'POST')).toHaveLength(1);
  });

  it('requires current customer ownership and does not launch a paid or expired order', async () => {
    const denied = setup({ 'POST /rest/v1/rpc/phase3_store_orders': [] });
    expect((await denied.handle(userRequest({ action: 'resume', orderId }))).status).toBe(404);
    expect(denied.transport).toHaveBeenCalledTimes(1);

    const paid = setup({ 'POST /rest/v1/rpc/phase3_store_orders': [{ ...appOrder, status: 'confirmed' }] });
    expect(await (await paid.handle(userRequest({ action: 'resume', orderId }))).json()).toEqual({ orderId });
    expect(paid.transport).toHaveBeenCalledTimes(1);

    const expired = setup({ 'POST /rest/v1/rpc/phase3_store_orders': [{ ...appOrder, expiresAt: new Date(time - 1).toISOString() }] });
    expect((await expired.handle(userRequest({ action: 'resume', orderId }))).status).toBe(409);
    expect(expired.transport).toHaveBeenCalledTimes(1);
  });

  it('does not register a replacement link with an untrusted URL or matching reference but wrong total', async () => {
    for (const bad of [{ short_url: 'https://rzp.io.example.com/i/test' }, { amount: 1 }]) {
      const { handle, transport } = setup({ 'POST /v1/payment_links': { ...providerLink, ...bad } });
      expect((await handle(userRequest())).status).toBe(502);
      expect(transport).toHaveBeenCalledTimes(3);
    }
  });

  it('does not create a fresh provider link with less than 15 minutes left in the stock hold', async () => {
    const { handle, transport } = setup({
      'POST /rest/v1/rpc/phase3_store_test_reserve': { ...appOrder, expiresAt: new Date(time + 10 * 60000).toISOString() },
    });
    expect((await handle(userRequest())).status).toBe(409);
    expect(transport).toHaveBeenCalledTimes(2);
  });

  it('rejects an altered body and ignores signed events for other integrations', async () => {
    const { handle, transport } = setup();
    expect((await handle(await paidEvent({ signed: false }))).status).toBe(401);
    expect(await (await handle(await paidEvent({ event: 'payment.authorized' }))).json()).toEqual({ ignored: true });
    expect(await (await handle(await paidEvent({ reference: 'other_checkout' }))).json()).toEqual({ ignored: true });
    expect(transport).not.toHaveBeenCalled();
  });

  it('uses fetched canonical payment data and passes the same replay keys on retry', async () => {
    const { handle, transport } = setup({}, { AYUZEE_STORE_TEST_ORIGIN: 'http://localhost:5173' });
    for (let retry = 0; retry < 2; retry++) {
      const response = await handle(await paidEvent());
      expect(await response.json()).toEqual({ received: true });
    }
    const writes = transport.mock.calls.filter(([url]) => String(url).endsWith('phase3_store_record_capture'));
    expect(writes.map(([, request]) => JSON.parse(String(request?.body)))).toEqual(Array.from({ length: 2 }, () => ({
      provider_name: 'razorpay_test', provider_order_reference: 'plink_TestOnly', provider_capture_reference: 'pay_TestOnly',
      provider_event_reference: 'evt_TestOnly', amount_minor: 12345, currency_code: 'INR',
    })));
  });

  it('rejects a validly signed event if the fetched payment belongs to another order or is uncaptured', async () => {
    for (const mismatch of [{ order_id: 'order_Other' }, { captured: false }]) {
      const { handle, transport } = setup({ 'GET /v1/payments/pay_TestOnly': { ...capturedPayment, ...mismatch } });
      expect((await handle(await paidEvent())).status).toBe(502);
      expect(transport).toHaveBeenCalledTimes(2);
    }
  });
});
