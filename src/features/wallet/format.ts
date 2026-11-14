import type { WalletStatus } from './model';

const grouped = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });
// Integer arithmetic preserves paise even beyond JavaScript's safe number range.
export function formatWalletAmount(value: string, unit: WalletStatus['unit']): string {
  const amount = BigInt(value);
  const absolute = amount < 0n ? -amount : amount;
  const sign = amount < 0n ? '−' : '';
  if (unit === 'COIN') return `${sign}${grouped.format(absolute)} coins`;
  return `${sign}₹${grouped.format(absolute / 100n)}.${String(absolute % 100n).padStart(2, '0')}`;
}
