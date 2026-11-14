// Prerender only accepted informational routes. Preview/account/private content
// must not be crawled or fetched using production credentials during a build.
import { readFile } from 'node:fs/promises';
export async function fetchPrerenderRoutes() {
  return JSON.parse(await readFile(new URL('../src/lib/indexableRoutes.json', import.meta.url), 'utf8'));
}
