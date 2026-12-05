import { isUuid, maxQuantity, type CartLineInput, type GuestCart } from './types';

const guestKey = 'ayuzee-v2-guest-cart';
export const maxCartLines = 24;

export function readGuestCart(): GuestCart {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(guestKey) ?? 'null');
    if (value && typeof value === 'object' && 'id' in value && typeof value.id === 'string'
      && isUuid(value.id) && 'items' in value && Array.isArray(value.items)) {
      const items = new Map<string, CartLineInput>();
      for (const row of value.items.slice(0, maxCartLines)) {
        if (row && typeof row.variantId === 'string' && isUuid(row.variantId)
          && Number.isInteger(row.quantity) && row.quantity > 0 && row.quantity <= maxQuantity) {
          items.set(row.variantId, { variantId: row.variantId, quantity: row.quantity });
        }
      }
      return { id: value.id, items: [...items.values()] };
    }
  } catch {
    // Blocked or invalid storage leaves a fresh cart for the visit.
  }
  return { id: crypto.randomUUID(), items: [] };
}

function persist(cart: GuestCart) {
  try { window.localStorage.setItem(guestKey, JSON.stringify(cart)); }
  catch { /* Keep the in-memory cart available if storage is blocked. */ }
  return cart;
}

export function setGuestQuantity(cart: GuestCart, variantId: string, quantity: number) {
  if (!isUuid(variantId) || !Number.isInteger(quantity) || quantity < 0 || quantity > maxQuantity) {
    throw new Error('Choose a valid quantity.');
  }
  const existing = cart.items.some(line => line.variantId === variantId);
  if (!existing && quantity > 0 && cart.items.length >= maxCartLines) {
    throw new Error('Remove an item before adding another product.');
  }
  const items = quantity === 0 ? cart.items.filter(line => line.variantId !== variantId)
    : existing ? cart.items.map(line => line.variantId === variantId ? { variantId, quantity } : line)
      : [...cart.items, { variantId, quantity }];
  // Bind each merge key to one immutable snapshot, including edits made in another tab.
  return persist({ id: crypto.randomUUID(), items });
}

export function clearMergedGuestCart(merged: GuestCart) {
  const current = readGuestCart();
  if (current.id !== merged.id) return current;
  const items = current.items.filter(item => item.quantity > (merged.items.find(line => line.variantId === item.variantId)?.quantity ?? 0));
  return persist({ id: crypto.randomUUID(), items });
}
