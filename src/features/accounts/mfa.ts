import { z } from 'zod';
import type { GoTrueClient } from '@supabase/supabase-js';
const factor = z.object({ id: z.string().uuid(), friendly_name: z.string().optional(), status: z.enum(['verified', 'unverified']) });
export interface MfaSource {
  status(): Promise<{ current: 'aal1' | 'aal2'; factors: { id: string; name: string; verified: boolean }[] }>;
  enroll(): Promise<{ id: string; secret: string; qr: string }>;
  verify(id: string, code: string): Promise<void>;
  remove(id: string): Promise<void>;
}
export function createMfaSource(mfa: GoTrueClient['mfa'], refresh: () => Promise<void>): MfaSource {
  const fail = () => Error('Account security could not be updated. Retry, or contact Ayuzee if you no longer have your authenticator.');
  return {
    async status() {
      const [level, factors] = await Promise.all([mfa.getAuthenticatorAssuranceLevel(), mfa.listFactors()]);
      if (level.error || factors.error) throw fail();
      return { current: z.enum(['aal1', 'aal2']).parse(level.data.currentLevel), factors: z.array(factor).parse(factors.data.totp).map(value => ({ id: value.id, name: value.friendly_name || 'Authenticator', verified: value.status === 'verified' })) };
    },
    async enroll() {
      const result = await mfa.enroll({ factorType: 'totp', friendlyName: 'Ayuzee authenticator' }); if (result.error) throw fail();
      return { id: z.string().uuid().parse(result.data.id), secret: z.string().min(16).max(200).regex(/^[A-Z2-7]+=*$/).parse(result.data.totp.secret), qr: z.string().startsWith('data:image/svg+xml;utf-8,').parse(result.data.totp.qr_code) };
    },
    async verify(id, code) {
      const value = z.object({ factorId: z.string().uuid(), code: z.string().regex(/^[0-9]{6}$/) }).parse({ factorId: id, code });
      const result = await mfa.challengeAndVerify(value); if (result.error) throw fail(); await refresh();
    },
    async remove(id) { const result = await mfa.unenroll({ factorId: z.string().uuid().parse(id) }); if (result.error) throw fail(); await refresh(); },
  };
}
