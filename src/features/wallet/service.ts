import type { SupabaseClient } from '@supabase/supabase-js';
import type { Json } from '@/integrations/supabase/types';
import { previewSupabase } from '@/integrations/preview/client';
import { createWalletSource } from './gateway';

// A separate candidate contract; the generated live schema stays unchanged.
type WalletDatabase = { public: {
  Tables: Record<never, never>; Views: Record<never, never>;
  Functions: { wallet_ledger_status: { Args: { p_payload: Json }; Returns: Json } };
  Enums: Record<never, never>; CompositeTypes: Record<never, never>;
} };
const client = previewSupabase as unknown as Pick<SupabaseClient<WalletDatabase>, 'rpc'>;
export const walletSource = (workspace: string) => createWalletSource(async (payload, signal) => {
  const request = client.rpc('wallet_ledger_status', { p_payload: payload as Json });
  return signal ? await request.abortSignal(signal) : await request;
}, workspace);
