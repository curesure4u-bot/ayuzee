import type { SupabaseClient } from '@supabase/supabase-js';
import type { Json } from '@/integrations/supabase/types';
import { previewSupabase } from '@/integrations/preview/client';
import { createProfileSource } from './gateway';
type Candidate = { public: { Tables: Record<never, never>; Views: Record<never, never>; Functions: { professional_portal: { Args: { p_action: string; p_payload: Json }; Returns: Json } }; Enums: Record<never, never>; CompositeTypes: Record<never, never> } };
const client = previewSupabase as unknown as Pick<SupabaseClient<Candidate>, 'rpc'>;
export const profileSource = (workspace: string) => createProfileSource(async (action, payload, signal) => {
  const request = client.rpc('professional_portal', { p_action: action, p_payload: payload as Json });
  return signal ? await request.abortSignal(signal) : await request;
}, workspace);
