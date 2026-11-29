import { describe, expect, it } from 'vitest';
import { accountRoles } from './roles';
import { mayEnterRoute, routePolicy } from './routePolicy';
import { navigationEntries, navigationWorkspace } from './navigation';
import { roleFeatures } from './policy';
import inventory from './routeInventory.json';
const identity = (roles: readonly string[]) => ({ userId: 'synthetic-owner', ready: true, roles });
describe('legacy entrypoints and shared navigation', () => {
  it.each(accountRoles)('%s search exposes only its workspace and explicit tools', role => {
    const entries=navigationEntries(identity([role]),'/');
    expect(entries.filter(item=>item.path.startsWith('/workspace/')).map(item=>item.path)).toEqual([`/workspace/${role}`,...roleFeatures[role].map(feature=>`/workspace/${role}/${feature}`)]);
    for(const other of accountRoles.filter(item=>item!==role))expect(mayEnterRoute(identity([role]),`/workspace/${other}`)).toBe(false);
  });
  it('does not merge multiple roles or promote a forged workspace hint', () => {
    const multi=identity(['patient','doctor']);expect(navigationWorkspace(multi,'/')).toBeNull();
    expect(navigationEntries(multi,'/').some(item=>item.path.includes('/workspace/'))).toBe(false);
    expect(navigationEntries(multi,'/workspace/patient').some(item=>item.path.includes('doctor.cases'))).toBe(false);
    expect(navigationWorkspace(identity(['patient']),'/feed','doctor')).toBeNull();
    expect(navigationWorkspace(identity(['custom-admin']),'/')).toBeNull();
  });
  it('requires actual profession, specialist admin or membership instead of broad admin shortcuts', () => {
    expect(mayEnterRoute(identity(['patient']),'/doctor/patients')).toBe(false);
    expect(mayEnterRoute(identity(['doctor']),'/doctor/patients')).toBe(true);
    expect(mayEnterRoute(identity(['admin','super_admin']),'/doctor/patients')).toBe(false);
    expect(mayEnterRoute(identity(['product_admin']),'/admin/products')).toBe(true);
    expect(mayEnterRoute(identity(['product_admin']),'/admin/finance')).toBe(false);
    expect(mayEnterRoute(identity(['super_admin']),'/hms/clinical')).toBe(false);
    expect(mayEnterRoute(identity(['doctor']),'/workspace/doctor/patient.records')).toBe(false);
  });
  it('classifies staff commerce routes before the public product matcher', () => {
    expect(mayEnterRoute(null, '/shop/synthetic-product')).toBe(true);
    expect(mayEnterRoute(null, '/checkout/orders')).toBe(false);
    expect(mayEnterRoute(identity(['patient']), '/checkout/orders')).toBe(true);
    expect(mayEnterRoute(identity(['patient']), '/shop/manage')).toBe(false);
    expect(mayEnterRoute(identity(['manufacturer']), '/shop/manage')).toBe(true);
    expect(mayEnterRoute(identity(['manufacturer']), '/shop/fulfilment')).toBe(false);
    expect(mayEnterRoute(identity(['orders_admin']), '/shop/fulfilment')).toBe(true);
    expect(mayEnterRoute(identity(['orders_admin']), '/shop/refunds')).toBe(true);
  });
  it('checks every registered route and keeps unknown legacy paths contained', () => {
    expect(inventory.count).toBeGreaterThan(1000);
    for(const pattern of inventory.paths){const path=pattern.replace(/:[^/]+/g,'synthetic-id').replace('*','synthetic-unknown');const policy=routePolicy(path);expect(['public','account','roles','hospital','contained']).toContain(policy.kind);if(policy.kind!=='public')expect(mayEnterRoute(null,path),pattern).toBe(false);}
    for(const path of ['/unknown-action','/admin/unreviewed','/workspace/unknown','/workspace/patient/doctor.cases','https://foreign.invalid/doctor','/%00admin'])expect(mayEnterRoute(identity(accountRoles),path)).toBe(false);
  });
  it('does not run private navigation while loading, revoked or missing identity', () => {
    for(const user of [null,{...identity(['doctor']),ready:false},identity([])])expect(navigationEntries(user,'/').some(item=>item.path.includes('/workspace/'))).toBe(false);
  });
});
