// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { clearMergedGuestCart, readGuestCart, setGuestQuantity } from './guest-cart';
import { storeDestination, storeSignIn } from './StoreAccess';
import { cartFlowPath, readCartReturn } from './cart-navigation';

vi.mock('../auth/supabase', () => ({ auth: undefined, supabase: undefined, authStore: {}, runAuthMutation: vi.fn() }));
afterEach(() => window.localStorage.clear());

describe('store account entry', () => {
  it('preserves eligible store return locations without accepting another origin or auth loop', () => {
    expect(storeDestination('/store/products/sample-oil?q=oil')).toBe('/store/products/sample-oil?q=oil');
    expect(storeSignIn('/store/checkout')).toBe('/store/sign-in?returnTo=%2Fstore%2Fcheckout');
    expect(storeDestination('/store/orders/11111111-1111-4111-8111-111111111111/confirmation?razorpay_payment_link_status=paid'))
      .toBe('/store/orders/11111111-1111-4111-8111-111111111111/confirmation');
    for (const location of ['//example.com/store/cart', '/store/../../elsewhere', '/store/\\example.com',
      '/store/sign-in?returnTo=/store/sign-in', '/workspace/doctor', 'https://example.com/store/cart']) {
      expect(storeDestination(location)).toBe('/store/account');
    }
  });
});

describe('guest checkout hand-off', () => {
  const product = '11111111-1111-4111-8111-111111111111';
  const another = '22222222-2222-4222-8222-222222222222';

  it('stores only a merge identifier, variant IDs and bounded quantities', () => {
    const cart = setGuestQuantity(readGuestCart(), product, 2);
    expect(readGuestCart()).toEqual({ id: cart.id, items: [{ variantId: product, quantity: 2 }] });
    expect(() => setGuestQuantity(cart, product, 21)).toThrow('valid quantity');
    expect(setGuestQuantity(cart, product, 0).items).toEqual([]);
  });

  it('clears a confirmed snapshot without erasing a product added in another tab', () => {
    const merged = setGuestQuantity(readGuestCart(), product, 1);
    const edited = setGuestQuantity(merged, another, 3);
    const next = clearMergedGuestCart(merged);
    expect(next.id).not.toBe(merged.id);
    expect(next).toEqual(edited);
    expect(clearMergedGuestCart(merged)).toEqual(next);
    expect(clearMergedGuestCart(next).items).toEqual([]);
  });

  it('updates a compatible line in place while keeping different variants separate', () => {
    let cart = setGuestQuantity(readGuestCart(), product, 1);
    cart = setGuestQuantity(cart, another, 1);
    cart = setGuestQuantity(cart, product, 3);
    expect(cart.items).toEqual([{ variantId: product, quantity: 3 }, { variantId: another, quantity: 1 }]);
  });
});

describe('cart return links', () => {
  it('preserves catalogue filters, quick view and scroll through checkout sign-in', () => {
    const context = { destination: '/store/products?q=oil&stock=1&sort=low&page=2&product=sample-oil', scrollY: 540 };
    const checkout = cartFlowPath('/store/checkout', context);
    const signIn = new URL(storeSignIn(checkout), 'https://ayuzee.invalid');
    expect(signIn.searchParams.get('returnTo')).toBe(checkout);
    expect(readCartReturn(new URL(checkout, 'https://ayuzee.invalid').searchParams)).toEqual(context);
  });

  it('falls back to the catalogue for untrusted or non-browsing destinations', () => {
    for (const path of ['/store/checkout', '/store/../login', '/store//products', '/store/sign-in',
      '/store/products\\evil', 'https://example.com/store/products', '/store/products/../../workspace/doctor']) {
      expect(readCartReturn(new URLSearchParams({ returnTo: path, returnScroll: '360' }))).toEqual({
        destination: '/store/products', scrollY: 0,
      });
    }
  });
});
