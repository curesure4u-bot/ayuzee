const stagingOrigin = import.meta.env.VITE_AYUZEE_STAGING_DIRECTORY_ORIGIN;
const apiOrigin = import.meta.env.VITE_SUPABASE_URL?.replace(/\/$/, '');

export const stagingDirectoryEnabled = typeof stagingOrigin === 'string'
  && /^https:\/\/[a-z0-9]+\.supabase\.co$/.test(stagingOrigin)
  && stagingOrigin === apiOrigin
  && /^sb_publishable_[A-Za-z0-9_-]+$/.test(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '');

export function isStagingDirectoryPath(path: string) {
  return stagingDirectoryEnabled && /^\/doctors(?:\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})?\/?$/.test(path);
}
