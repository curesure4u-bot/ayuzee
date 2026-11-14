import { readFile } from 'node:fs/promises';
import { programFixture } from './program-fixture.mjs';
import { communityTablesFixture } from './community-fixture.mjs';
export async function integratedCommunityFixture(db){await programFixture(db);await db.exec(await readFile(new URL('../../supabase/review-candidates/phase4-payouts.sql',import.meta.url),'utf8'));await communityTablesFixture(db);await db.exec(await readFile(new URL('../../supabase/review-candidates/phase2-community-lifecycle.sql',import.meta.url),'utf8'));}
