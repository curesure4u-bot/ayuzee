import { readFile } from 'node:fs/promises';
import { checkoutFixture } from './commerce-fixture.mjs';
// Auth column names/types verified against the existing local Supabase stack.
// These are synthetic sessions/factors, never real authenticator secrets.
export async function professionalFixture(db) {
  await checkoutFixture(db);
  await db.exec("ALTER TABLE auth.sessions ADD COLUMN aal text NOT NULL DEFAULT 'aal1';CREATE TABLE auth.mfa_factors(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE,status text NOT NULL);INSERT INTO auth.mfa_factors(user_id,status) SELECT id,'verified' FROM auth.users WHERE right(id::text,12) IN('000000000004','000000000011');UPDATE auth.sessions SET aal='aal2' WHERE user_id IN(SELECT user_id FROM auth.mfa_factors);");
  await db.exec(await readFile(new URL('../../supabase/review-candidates/phase1-professional-access.sql', import.meta.url), 'utf8'));
}
