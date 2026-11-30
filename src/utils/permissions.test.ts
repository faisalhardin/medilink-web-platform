import { describe, expect, it } from 'vitest';
import { hasExplicitPermission } from './permissions';
import { PERMISSIONS } from 'constants/permissions';

const manage = PERMISSIONS.servicePoint.manage;

describe('hasExplicitPermission', () => {
  it('returns false for null user', () => {
    expect(hasExplicitPermission(null, manage)).toBe(false);
  });

  it('returns false for administrator without the code', () => {
    expect(
      hasExplicitPermission(
        { roles: [{ role_id: 1, name: 'administrator' }], permissions: [] },
        manage
      )
    ).toBe(false);
  });

  it('returns true for administrator with the code', () => {
    expect(
      hasExplicitPermission(
        {
          roles: [{ role_id: 1, name: 'administrator' }],
          permissions: [manage],
        },
        manage
      )
    ).toBe(true);
  });

  it('returns true for staff with the code', () => {
    expect(
      hasExplicitPermission(
        {
          roles: [{ role_id: 2, name: 'doctor' }],
          permissions: [manage],
        },
        manage
      )
    ).toBe(true);
  });
});
