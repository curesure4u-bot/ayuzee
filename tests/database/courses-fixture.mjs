import { readFile } from 'node:fs/promises';
import { libraryFixture } from './library-fixture.mjs';
export async function coursesFixture(db){await libraryFixture(db);await db.exec(await readFile(new URL('../../supabase/review-candidates/phase4-courses.sql',import.meta.url),'utf8'));}
