import { describe, expect, it } from 'vitest';
import { getStagingConfig, stagingUrl } from './config';
import { entryDestination, isEntryRole, isWorkspace, readEffectiveRoles } from './roles';

describe('V2 account roles', () => {
  it('uses known roles only and excludes role-lookalike names', () => {
    expect(readEffectiveRoles({ user_id: 'patient-id', roles: ['patient', 'patient', 'administrator', 'branch_doctor', '__proto__'] }, 'patient-id')).toEqual(['patient']);
    expect(isWorkspace('constructor')).toBe(false);
  });

  it.each([
    { user_id: 'another-id', roles: ['doctor'] },
    { user_id: 'patient-id', roles: ['patient', 1] },
    { user_id: 'patient-id', roles: 'patient' },
  ])('rejects unverified grant payloads', payload => {
    expect(() => readEffectiveRoles(payload, 'patient-id')).toThrow();
  });

  it('uses a selected portal only when a corresponding grant exists', () => {
    expect(entryDestination('doctor', ['patient'])).toBe('/workspaces?from=doctor');
    expect(entryDestination('doctor', ['patient', 'doctor'])).toBe('/workspace/doctor');
    expect(isEntryRole('admin')).toBe(false);
  });

  it('accepts only a staging origin and a publishable browser key', () => {
    expect(getStagingConfig(stagingUrl, 'sb_publishable_fixture')).toEqual({ url: stagingUrl, key: 'sb_publishable_fixture' });
    expect(getStagingConfig('https://gsjkrmrumlxakcecpfiz.supabase.co', 'sb_publishable_fixture')).toBeNull();
    expect(getStagingConfig(stagingUrl, 'sb_secret_fixture')).toBeNull();
  });
});
