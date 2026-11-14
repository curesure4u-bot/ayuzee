import type { SupabaseClient } from '@supabase/supabase-js';
import type { Json } from '@/integrations/supabase/types';
import { previewSupabase } from '@/integrations/preview/client';
import { createPayoutSource } from './payouts';
type Candidate={public:{Tables:Record<never,never>;Views:Record<never,never>;Functions:{finance_payouts:{Args:{p_action:string;p_payload:Json};Returns:Json}};Enums:Record<never,never>;CompositeTypes:Record<never,never>}};
const client=previewSupabase as unknown as Pick<SupabaseClient<Candidate>,'rpc'>;
export const payoutSource=(workspace:string)=>createPayoutSource(async(action,payload,signal)=>{const request=client.rpc('finance_payouts',{p_action:action,p_payload:payload as Json});return signal?await request.abortSignal(signal):await request;},workspace);
export const mayRequestPayout=(workspace:string)=>['doctor','therapist','provider','venue_owner','manufacturer'].includes(workspace);
