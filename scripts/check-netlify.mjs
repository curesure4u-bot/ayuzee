import { getStagingConfig } from '../src/auth/config.ts';

const stagingSiteId = '93d9c1ea-5f80-4a22-99e8-4c69db93b82e';

if (process.env.NETLIFY !== 'true' || process.env.SITE_ID !== stagingSiteId || process.env.BRANCH !== 'ayuzee-v2') {
  throw new Error('Only the ayuzee-v2 branch on the dedicated Ayuzee V2 staging site can use this Netlify build.');
}

if (!getStagingConfig(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_PUBLISHABLE_KEY)) {
  throw new Error('Set the dedicated Ayuzee V2 Supabase URL and publishable key in the staging site build environment.');
}
