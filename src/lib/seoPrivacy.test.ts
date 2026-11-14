import { afterEach, describe, expect, it } from 'vitest';
import { getRouteSEO } from './seo.routes';
import { setSEO } from './seo';
import { cleanup } from '@testing-library/react';
afterEach(cleanup);
describe('private pages never inherit public indexing metadata', () => {
  it.each(['/workspace/doctor/doctor.cases', '/account/profile', '/wallet', '/feed', '/feed/foreign-id', '/auth/callback', '/doctor/patients', '/hms/lab', '/admin', '/shop/track', '/unknown-route'])('keeps %s noindex', path => { expect(getRouteSEO(path)?.noIndex).toBe(true); });
  it('replaces public canonical/schema when moving into a private route and removes private indexing only on a public page', () => {
    setSEO('Public', 'Public information', '/', { jsonLd: { '@type': 'Organization' } });
    setSEO('Your account', 'Private account', '/account', { noIndex: true });
    expect(document.querySelector('meta[name="robots"]')?.getAttribute('content')).toBe('noindex, nofollow');
    expect(document.getElementById('route-jsonld')).toBeNull();
    expect(document.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe('https://ayuzee.com/account');
    setSEO('About', 'Information', '/about-us'); expect(document.querySelector('meta[name="robots"]')).toBeNull();
  });
});
