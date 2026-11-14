import { z } from 'zod';
import { isAccountRole } from '@/features/access/roles';
import { walletStatus, walletUnit, type WalletSource } from './model';

export class WalletError extends Error {
  constructor(readonly kind: 'unavailable' | 'access' | 'protocol' | 'network') {
    super({
      unavailable: 'Wallet services are not available in this preview yet.',
      access: 'Your wallet access could not be checked. Return to your account or sign in again.',
      protocol: 'Wallet information could not be verified. Please try again later.',
      network: 'The recorded wallet could not be checked. Check your connection and retry.',
    }[kind]);
  }
}

// Deliberately no credit/debit/top-up method or caller-supplied owner ID.
export function createWalletSource(
  transport: (payload: Record<string, unknown>, signal?: AbortSignal) => Promise<{ data: unknown; error: unknown }>,
  workspace: string,
): WalletSource {
  return {
    async status(unit, page, signal) {
      if (!isAccountRole(workspace)) throw new WalletError('access');
      walletUnit.parse(unit);
      z.number().int().min(1).max(1000).parse(page);
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      let response: Awaited<ReturnType<typeof transport>>;
      try { response = await transport({ workspace, unit, page }, signal); }
      catch {
        if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
        throw new WalletError('network');
      }
      if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
      if (response.error) {
        const code = typeof response.error === 'object' && response.error !== null && 'code' in response.error ? String(response.error.code) : '';
        throw new WalletError(code === 'FEATURE_PREVIEW' ? 'unavailable' : ['42501', 'PGRST301', 'PGRST302'].includes(code) ? 'access' : 'network');
      }
      const parsed = walletStatus.safeParse(response.data);
      if (!parsed.success || parsed.data.unit !== unit) throw new WalletError('protocol');
      return parsed.data;
    },
  };
}
