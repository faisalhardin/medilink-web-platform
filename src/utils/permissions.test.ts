import { describe, expect, it } from 'vitest';
import { canManageRooms, hasExplicitPermission } from './permissions';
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

describe('canManageRooms', () => {
  it('is false for administrator without the grant', () => {
    expect(
      canManageRooms({
        roles: [{ role_id: 1, name: 'administrator' }],
        permissions: [],
      })
    ).toBe(false);
  });

  it('is true only with the explicit grant', () => {
    expect(
      canManageRooms({
        roles: [{ role_id: 1, name: 'administrator' }],
        permissions: [manage],
      })
    ).toBe(true);
  });
});
