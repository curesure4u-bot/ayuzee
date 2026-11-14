import { z } from 'zod';
import { isAccountRole } from '../access/roles';
import { application, applicationInput, decisionInput, professionalCategory, profile, profileInput, type ProfileSource } from './model';
export class ProfileError extends Error {
  constructor(readonly code: string) {
    super(code === 'P5601' ? 'This record changed. Reload it before saving again.' : code === 'P5602' ? 'This submission reference was already used with different details. Reload your application.' : code === 'FEATURE_PREVIEW' ? 'Profile services are not available in this preview yet.' : code === '42501' ? 'Your account cannot perform this action. Check your access or sign in again.' : 'This request could not be completed. Your saved data has not been replaced with sample information.');
  }
}
export function createProfileSource(
  transport: (action: string, payload: Record<string, unknown>, signal?: AbortSignal) => Promise<{ data: unknown; error: unknown }>,
  workspace: string,
  upload?: (file: File) => Promise<unknown>,
  download?: (id: string, workspace: string) => Promise<Blob>,
): ProfileSource {
  async function call(action: string, payload: Record<string, unknown>, signal?: AbortSignal): Promise<unknown> {
    if (!isAccountRole(workspace)) throw new ProfileError('42501');
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    let response: Awaited<ReturnType<typeof transport>>;
    try { response = await transport(action, { workspace, ...payload }, signal); } catch { throw new ProfileError('network'); }
    if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError');
    if (response.error) throw new ProfileError(typeof response.error === 'object' && 'code' in response.error ? String(response.error.code) : 'network');
    return response.data;
  }
  return {
    async profile(signal) { return z.object({ profile: profile.nullable() }).strict().parse(await call('profile', {}, signal)).profile; },
    async save(input, revision) { return z.object({ profile }).strict().parse(await call('save_profile', { profile: profileInput.parse(input), revision: z.number().int().nonnegative().parse(revision) })).profile; },
    async applications(signal) { return z.object({ applications: z.array(application).max(6) }).strict().parse(await call('applications', {}, signal)).applications; },
    async submit(input) { return z.object({ application }).strict().parse(await call('submit', applicationInput.parse(input))).application; },
    async queue(category, page, signal) { return z.object({ applications: z.array(application).max(20) }).strict().parse(await call('queue', { category: professionalCategory.parse(category), page: z.number().int().min(1).max(1000).parse(page) }, signal)).applications; },
    async decide(input) { return z.object({ application }).strict().parse(await call('decide', decisionInput.parse(input))).application; },
    async upload(file) {
      if (!isAccountRole(workspace)) throw new ProfileError('42501');
      if (!upload) throw new ProfileError('FEATURE_PREVIEW');
      if (file.size < 1 || file.size > 5242880 || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) throw new Error('Choose a PDF, JPEG or PNG file up to 5 MB.');
      return z.object({ id: z.string().uuid() }).strict().parse(await upload(file)).id;
    },
    async document(id) {
      if (!isAccountRole(workspace)) throw new ProfileError('42501');
      const documentId = z.string().uuid().parse(id);
      if (!download) throw new ProfileError('FEATURE_PREVIEW');
      const file = await download(documentId, workspace);
      if (file.size < 1 || file.size > 5242880 || !['application/pdf', 'image/jpeg', 'image/png'].includes(file.type)) throw new ProfileError('protocol');
      return file;
    },
  };
}
