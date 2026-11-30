import { describe, expect, it } from 'vitest';
import {
  parseServicePointError,
  shouldSkipServicePointErrorReport,
  SERVICE_POINT_ERROR_NAMES,
} from './apiErrors';
import type { ServicePointErrorName } from '@models/servicePoint';

function commonerrBody(
  error_name: string,
  extras?: { error_description?: string; count?: number }
) {
  return {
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

  it.each(knownNames)('parses known name %s and skips toast', (name) => {
    const error = commonerrBody(name);
    expect(parseServicePointError(error)).toEqual({ name });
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

  it('returns null for unknown error_name', () => {
    const error = commonerrBody('totally_unknown');
    expect(parseServicePointError(error)).toBeNull();
    expect(shouldSkipServicePointErrorReport(error)).toBe(false);
  });

  it('returns null when error_messages is empty', () => {
    const error = {
      response: { status: 409, data: { error_messages: [] } },
    };
    expect(parseServicePointError(error)).toBeNull();
    expect(shouldSkipServicePointErrorReport(error)).toBe(false);
  });

  it('returns null when error_messages is missing', () => {
    const error = {
      response: { status: 409, data: {} },
    };
    expect(parseServicePointError(error)).toBeNull();
    expect(shouldSkipServicePointErrorReport(error)).toBe(false);
  });
});
