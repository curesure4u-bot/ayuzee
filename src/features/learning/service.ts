import type { SupabaseClient } from '@supabase/supabase-js';
import type { Json } from '@/integrations/supabase/types';
import { previewSupabase } from '@/integrations/preview/client';
import { createCourseSource } from './courses';
import { createLibrarySource } from './library';
import { createRewardsSource } from './rewards';
import { createQuizSource } from './gateway';
type Candidate={public:{Tables:Record<never,never>;Views:Record<never,never>;Functions:{learning_courses:{Args:{p_action:string;p_payload:Json};Returns:Json};learning_rewards:{Args:{p_action:string;p_payload:Json};Returns:Json};learning_library:{Args:{p_payload:Json};Returns:Json};learning_quiz:{Args:{p_action:string;p_payload:Json};Returns:Json}};Enums:Record<never,never>;CompositeTypes:Record<never,never>}};
const client=previewSupabase as unknown as Pick<SupabaseClient<Candidate>,'rpc'>;
export const quizSource=(workspace:string)=>createQuizSource(async(action,payload,signal)=>{const request=client.rpc('learning_quiz',{p_action:action,p_payload:payload as Json});return signal?await request.abortSignal(signal):await request;},workspace);

export const librarySource=(workspace:string)=>createLibrarySource(async(payload,signal)=>{const request=client.rpc('learning_library',{p_payload:payload as Json});return signal?await request.abortSignal(signal):await request;},workspace);

export const rewardsSource=(workspace:string)=>createRewardsSource(async(action,payload,signal)=>{const request=client.rpc('learning_rewards',{p_action:action,p_payload:payload as Json});return signal?await request.abortSignal(signal):await request;},workspace);

export const courseSource=(workspace:string)=>createCourseSource(async(action,payload,signal)=>{const request=client.rpc('learning_courses',{p_action:action,p_payload:payload as Json});return signal?await request.abortSignal(signal):await request;},workspace);
