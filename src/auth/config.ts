export const stagingUrl = 'https://abodohnwfcfpduvnighr.supabase.co';

export function getStagingConfig(url?: string, key?: string) {
  const normalizedUrl = url?.trim().replace(/\/$/, '');
  const normalizedKey = key?.trim();
  if (normalizedUrl !== stagingUrl || !normalizedKey || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(normalizedKey)) return null;
  return { url: stagingUrl, key: normalizedKey };
}
