import { supabase } from '../auth/supabase';
import { isUuid } from './types';
import type { GuestCart, StoreAddress, StoreCart, StoreCustomer, StoreOrder, StoreProduct, StoreQuote } from './types';

export async function storeRpc<T>(name: string, args: Record<string, unknown> = {}, signal?: AbortSignal): Promise<T> {
  if (!supabase) throw new Error('The store connection is unavailable.');
  const timeout = AbortSignal.timeout(15000);
  const { data, error } = await supabase.rpc(`phase3_store_${name}`, args)
    .abortSignal(signal ? AbortSignal.any([signal, timeout]) : timeout);
  if (error?.code === '42501') throw new Error('This action is unavailable to your account.');
  if (name === 'cart_set' && error?.code === '23514') {
    throw new Error('That quantity is unavailable or exceeds this item’s purchase limit. Try a smaller quantity.');
  }
  if (error?.code === '22023' || error?.code === '23514') throw new Error('Review your details and try again.');
  if (error) throw new Error('The store request could not be completed. Try again.');
  return data as T;
}
const rpc = storeRpc;

export async function readCatalogue(selection: { search?: string; slug?: string; variants?: string[] }, signal: AbortSignal) {
  const args = {
    ...(selection.search?.trim() ? { search_text: selection.search.trim() } : {}),
    ...(selection.slug ? { product_slug: selection.slug } : {}),
    ...(selection.variants ? { variant_ids: selection.variants } : {}),
  };
  if (selection.variants?.length === 0) return [];
  return rpc<StoreProduct[]>('catalogue', { ...args, limit_count: 96 }, signal);
}

export const readCustomer = (signal: AbortSignal) => rpc<StoreCustomer | null>('account', {}, signal);
export const enableCustomer = (name: string) => rpc<StoreCustomer>('enable', { name });
export const readCart = (signal?: AbortSignal) => rpc<StoreCart>('cart', {}, signal);
export const setCartQuantity = (variantId: string, quantity: number) =>
  rpc<StoreCart>('cart_set', { variant_id: variantId, quantity });
export const mergeCart = (cart: GuestCart) => rpc<StoreCart>('cart_merge', { items: cart.items, idempotency_key: cart.id });
export const readWishlist = (signal?: AbortSignal) => rpc<StoreProduct[]>('wishlist', {}, signal);
export const setWishlist = (variantId: string, saved: boolean) =>
  rpc<StoreProduct[]>('wishlist_set', { variant_id: variantId, saved });
export const readAddresses = (signal: AbortSignal) => rpc<StoreAddress[]>('addresses', {}, signal);
export const saveAddress = (address: Omit<StoreAddress, 'id'>, id?: string) =>
  rpc<StoreAddress[]>('address_save', { address_id: id ?? null, details: address });
export const removeAddress = (id: string) => rpc<StoreAddress[]>('address_remove', { address_id: id });
export const quoteCart = (id: string) => rpc<StoreQuote>('quote', { address_id: id });
export const storeTestPayments = import.meta.env.DEV && import.meta.env.VITE_STORE_TEST_PAYMENTS === 'true';

type TestPaymentRequest = { action: 'start'; addressId: string; idempotencyKey: string; quoteToken: string }
  | { action: 'resume'; orderId: string };

export async function prepareTestPayment(body: TestPaymentRequest, signal: AbortSignal) {
  if (!supabase || !storeTestPayments) throw new Error('Test payments are unavailable.');
  const { data, error } = await supabase.functions.invoke<{ orderId?: string; url?: string }>('store-test-payments', {
    body, signal: AbortSignal.any([signal, AbortSignal.timeout(45000)]),
  });
  if (error || typeof data?.orderId !== 'string' || !isUuid(data.orderId)
    || (body.action === 'resume' && data.orderId !== body.orderId)
    || (data.url !== undefined && (typeof data.url !== 'string' || !/^https:\/\/rzp\.io\/(?:i|r|rzp)\/[A-Za-z0-9_-]+$/.test(data.url)))) {
    throw new Error('Test checkout could not continue. Check your orders before trying again.');
  }
  return { orderId: data.orderId, url: data.url };
}

export const readOrders = (signal: AbortSignal, id?: string) =>
  rpc<StoreOrder[]>('orders', id ? { order_id: id } : {}, signal);
export const readPayments = (signal: AbortSignal) =>
  rpc<{ id: string; orderId: string; reference: string; amountMinor: number; currency: string; status: string; createdAt: string }[]>(
    'payments', {}, signal);
export const readPrescriptionOptions = (signal: AbortSignal) =>
  rpc<{ id: string; reference: string; issuedAt: string; medicine: string; products: StoreProduct[] }[]>('prescription_options', {}, signal);
