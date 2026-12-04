import { describe, expect, it } from 'vitest';
import {
  isCallerHandledError,
  parseServicePointError,
  shouldSkipVisitRoomMoveErrorReport,
  shouldSkipServicePointErrorReport,
  SERVICE_POINT_ERROR_NAMES,
} from './apiErrors';
import type { ServicePointErrorName } from '@models/servicePoint';

const ROOM_LIST_URL = '/v1/journey/service-point';
const STAFF_URL = '/v1/staff';

function commonerrBody(
  error_name: string,
  extras?: { error_description?: string; count?: number; url?: string }
) {
  return {
    config: { url: extras?.url ?? ROOM_LIST_URL },
    response: {
      status: 409,
      data: {
        error_messages: [
          {
            error_name,
            error_description: extras?.error_description ?? error_name,
            ...(extras?.count !== undefined ? { count: extras.count } : {}),
          },
        ],
      },
    },
  };
}

describe('parseServicePointError / shouldSkipServicePointErrorReport', () => {
  const knownNames = [...SERVICE_POINT_ERROR_NAMES] as ServicePointErrorName[];

  it.each(knownNames)('parses known name %s and skips toast on Room URL', (name) => {
    const error = commonerrBody(name);
    expect(parseServicePointError(error)).toEqual({ name });
    expect(shouldSkipServicePointErrorReport(error)).toBe(true);
  });

  // FE-3 acceptance #6: a 409 `clearing` on create/rename parses to an inline
  // field error (name only). Backend cannot return it until SH-2; this pins the parse.
  it('parses a 409 clearing on a create/rename response to { name: "clearing" }', () => {
    const error = commonerrBody('clearing', { url: '/v1/journey/service-point/42' });
    expect(parseServicePointError(error)).toEqual({ name: 'clearing' });
    expect(shouldSkipServicePointErrorReport(error)).toBe(true);
  });

  it('includes count when room_has_open_visits has count: 3', () => {
    const error = commonerrBody('room_has_open_visits', { count: 3 });
    expect(parseServicePointError(error)).toEqual({
      name: 'room_has_open_visits',
      count: 3,
    });
    expect(shouldSkipServicePointErrorReport(error)).toBe(true);
  });

  it('omits count when room_has_open_visits has no count', () => {
    const error = commonerrBody('room_has_open_visits');
    expect(parseServicePointError(error)).toEqual({ name: 'room_has_open_visits' });
    expect(shouldSkipServicePointErrorReport(error)).toBe(true);
  });

  it('does not skip toast for staff-route insufficient_permissions', () => {
    const error = commonerrBody('insufficient_permissions', {
      url: STAFF_URL,
    });
    expect(parseServicePointError(error)).toBeNull();
    expect(shouldSkipServicePointErrorReport(error)).toBe(false);
  });

  it('does not skip toast for Room-route insufficient_permissions', () => {
    const error = commonerrBody('insufficient_permissions', {
      url: ROOM_LIST_URL,
    });
    expect(parseServicePointError(error)).toBeNull();
    expect(shouldSkipServicePointErrorReport(error)).toBe(false);
  });

  it('does not skip toast when URL is missing', () => {
    const error = {
      response: {
        status: 403,
        data: {
          error_messages: [{ error_name: 'name_taken', error_description: 'taken' }],
        },
      },
    };
    expect(parseServicePointError(error)).toEqual({ name: 'name_taken' });
    expect(shouldSkipServicePointErrorReport(error)).toBe(false);
  });

  it('skips toast for column service-points URL', () => {
    const error = commonerrBody('room_required', {
      url: '/v1/journey/point/abc123/service-points',
    });
    expect(shouldSkipServicePointErrorReport(error)).toBe(true);
  });

  it('returns null for unknown error_name', () => {
    const error = commonerrBody('totally_unknown');
    expect(parseServicePointError(error)).toBeNull();
    expect(shouldSkipServicePointErrorReport(error)).toBe(false);
  });

  it('returns null when error_messages is empty', () => {
    const error = {
      config: { url: ROOM_LIST_URL },
      response: { status: 409, data: { error_messages: [] } },
    };
    expect(parseServicePointError(error)).toBeNull();
    expect(shouldSkipServicePointErrorReport(error)).toBe(false);
  });

  it('returns null when error_messages is missing', () => {
    const error = {
      config: { url: ROOM_LIST_URL },
      response: { status: 409, data: {} },
    };
    expect(parseServicePointError(error)).toBeNull();
    expect(shouldSkipServicePointErrorReport(error)).toBe(false);
  });
});

describe('shouldSkipVisitRoomMoveErrorReport', () => {
  const visitPatch = (name: string) => ({
    config: { url: '/v1/visit/7' },
    response: {
      status: 400,
      data: { error_messages: [{ error_name: name, error_description: 'x' }] },
    },
  });

  it('skips room move errors on visit PATCH', () => {
    expect(shouldSkipVisitRoomMoveErrorReport(visitPatch('room_required'))).toBe(true);
    expect(shouldSkipVisitRoomMoveErrorReport(visitPatch('room_not_in_column'))).toBe(true);
  });

  it('skips room_required / room_not_in_column on visit create POST', () => {
    const visitCreate = (name: string) => ({
      config: { url: '/v1/visit', method: 'post' },
      response: {
        status: 400,
        data: { error_messages: [{ error_name: name, error_description: 'x' }] },
      },
    });
    expect(shouldSkipVisitRoomMoveErrorReport(visitCreate('room_required'))).toBe(
      true
    );
    expect(
      shouldSkipVisitRoomMoveErrorReport(visitCreate('room_not_in_column'))
    ).toBe(true);
    expect(shouldSkipVisitRoomMoveErrorReport(visitCreate('name_taken'))).toBe(
      false
    );
  });

  it('does not skip other visit errors', () => {
    expect(shouldSkipVisitRoomMoveErrorReport(visitPatch('name_taken'))).toBe(false);
  });
});

describe('isCallerHandledError', () => {
  const err = (status: number, skipErrorReport?: boolean) => ({
    config: { url: ROOM_LIST_URL, skipErrorReport },
    response: { status, data: {} },
  });

  it('skips the toast for a flagged 403 or 404', () => {
    expect(isCallerHandledError(err(403, true))).toBe(true);
    expect(isCallerHandledError(err(404, true))).toBe(true);
  });

  it('still toasts an unflagged Room 403 or 404', () => {
    expect(isCallerHandledError(err(403))).toBe(false);
    expect(isCallerHandledError(err(404))).toBe(false);
    // and the service-point skip does not swallow it either
    expect(shouldSkipServicePointErrorReport(err(403))).toBe(false);
  });

  it('still toasts other statuses on a flagged call', () => {
    expect(isCallerHandledError(err(400, true))).toBe(false);
    expect(isCallerHandledError(err(409, true))).toBe(false);
  });

  it('ignores non-error values', () => {
    expect(isCallerHandledError(null)).toBe(false);
    expect(isCallerHandledError('boom')).toBe(false);
  });
});
