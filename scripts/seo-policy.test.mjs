import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fetchPrerenderRoutes } from './fetch-prerender-routes.mjs';
test('sitemap and prerender only contain the same accepted static public pages', async () => {
  const routes = await fetchPrerenderRoutes();
  const xml = await readFile(new URL('../public/sitemap.xml',import.meta.url),'utf8');
  assert.deepEqual([...xml.matchAll(/<loc>https:\/\/ayuzee\.com([^<]+)<\/loc>/g)].map(m=>m[1]),routes);
  assert.ok(!routes.some(route=>/feed|account|wallet|checkout|doctor|admin|hms|track/.test(route)));
});
test('specific search bots cannot bypass the private indexing exclusions', async () => {
  const robots = await readFile(new URL('../public/robots.txt',import.meta.url),'utf8');
  assert.deepEqual([...robots.matchAll(/^User-agent: (.+)$/gm)].map(m=>m[1]),['*']);
  for(const path of ['/account','/workspace','/wallet','/feed','/admin','/hms','/auth','/dashboard'])assert.ok(robots.includes('Disallow: '+path));
});
test('prerender route discovery does not contact a production database', async () => {
  const fetch = globalThis.fetch;let calls=0;globalThis.fetch=()=>{calls++;throw Error('No network during route discovery');};
  try{assert.ok((await fetchPrerenderRoutes()).includes('/'));assert.equal(calls,0);}finally{globalThis.fetch=fetch;}
});
