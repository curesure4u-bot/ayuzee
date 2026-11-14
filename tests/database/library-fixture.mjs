import { readFile } from 'node:fs/promises';
import { programFixture } from './program-fixture.mjs';
export async function libraryFixture(db){await programFixture(db);for(const source of ['phase3-payments.sql','phase3-fulfilment.sql','phase3-refunds.sql','phase4-entitlements.sql','phase4-digital-delivery.sql'])await db.exec(await readFile(new URL('../../supabase/review-candidates/'+source,import.meta.url),'utf8'));}
