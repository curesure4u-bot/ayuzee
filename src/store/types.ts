export interface StoreProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  ingredients?: string;
  precautions?: string;
  brand: string;
  manufacturer: string;
  category: string;
  formulation: string;
  variantId: string;
  packSize: string;
  priceMinor: number;
  currency: string;
  image?: string;
  available: boolean;
  restricted: boolean;
  purchaseEligibility?: 'general_sale' | 'prescription_required' | 'manual_verification' | 'restricted' | 'unavailable';
  featured: boolean;
}

export interface CartLineInput { variantId: string; quantity: number }
export interface CartLine extends CartLineInput { product: StoreProduct | null }
export interface StoreCart { items: CartLine[]; currency: string; adjustments?: string[] }
export interface GuestCart { id: string; items: CartLineInput[] }
export interface StoreCustomer { id: string; name: string }
export interface StoreAddress {
  id: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  locality?: string;
  country: string;
  instructions?: string;
  isDefault: boolean;
}
export interface StoreOrder {
  id: string;
  reference: string;
  status: string;
  createdAt: string;
  expiresAt?: string;
  totalMinor: number;
  subtotalMinor: number;
  deliveryMinor: number;
  currency: string;
  items: { id: string; variantId: string; name: string; packSize: string; priceMinor: number; quantity: number }[];
  address?: StoreAddress;
}
export interface StoreQuote {
  available: boolean;
  reason?: string;
  subtotalMinor?: number;
  deliveryMinor?: number;
  totalMinor?: number;
  currency?: string;
  quoteToken?: string;
}

export const maxQuantity = 20;
export const isUuid = (value: string) => /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
export function storeMoney(amount: number, currency = 'INR') {
  const formatter = new Intl.NumberFormat('en-IN', { style: 'currency', currency, minimumFractionDigits: 0 });
  const minorUnits = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(amount / 10 ** minorUnits);
}
