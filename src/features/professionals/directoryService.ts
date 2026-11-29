import { createClient } from '@supabase/supabase-js';
import { previewSupabase } from '@/integrations/preview/client';
import { stagingDirectoryEnabled } from '@/lib/stagingDirectory';
import { z } from 'zod';
import { createDirectorySource, directoryFields, directoryOrder, DIRECTORY_PAGE_SIZE, directorySearchPattern, publicDoctorRow, toPublicDoctor } from './directoryGateway';
import type { DirectoryDatabase, DirectoryReadClient } from './directoryContract';

const directoryClient: DirectoryReadClient = stagingDirectoryEnabled
  ? createClient<DirectoryDatabase>(import.meta.env.VITE_SUPABASE_URL, import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY, {
    accessToken: async () => null,
  })
  : previewSupabase as unknown as DirectoryReadClient;

export const doctorDirectory = createDirectorySource(async (filters, signal) => {
  let request = directoryClient.from('doctors_public').select(directoryFields, { count: 'exact' })
    .eq('is_approved', true).eq('public_profile', true);
  if (filters.query) request = request.ilike('full_name', directorySearchPattern(filters.query));
  if (filters.city) request = request.ilike('city', directorySearchPattern(filters.city));
  if (filters.category !== 'All') request = request.eq('category', filters.category);
  if (filters.mode === 'video') request = request.eq('video_available', true);
  if (filters.mode === 'in_clinic') request = request.eq('in_clinic_available', true);
  if (filters.maxFee !== null) request = request.lte('consultation_fee', filters.maxFee);
  const order = directoryOrder[filters.sort];
  const first = (filters.page - 1) * DIRECTORY_PAGE_SIZE;
  return request.order(order.column, { ascending: order.ascending, nullsFirst: false })
    .order('id', { ascending: true }).range(first, first + DIRECTORY_PAGE_SIZE - 1).abortSignal(signal);
});

export async function getDirectoryProfile(id: string, signal: AbortSignal) {
  if (!stagingDirectoryEnabled || !z.string().uuid().safeParse(id).success) return null;
  const { data, error } = await directoryClient.from('doctors_public').select(directoryFields)
    .eq('id', id).eq('is_approved', true).eq('public_profile', true).abortSignal(signal).maybeSingle();
  if (error) throw new Error('The doctor profile could not be loaded. Please try again.');
  return data === null ? null : toPublicDoctor(publicDoctorRow.parse(data));
}
