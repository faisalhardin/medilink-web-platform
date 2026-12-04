import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanSpecificAuthStorage } from './authCleanup';
import {
  getCachedJourneyPointRooms,
  setCachedJourneyPointRooms,
} from './journeyPointRoomsCache';
import type { JourneyPointRooms } from '@models/servicePoint';

describe('cleanSpecificAuthStorage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('empties the journey-point rooms cache', () => {
    vi.stubGlobal('sessionStorage', { removeItem: vi.fn() });

    const value: JourneyPointRooms = {
      picker_required: false,
      items: [{ id: 1, name: 'Room A', is_clinical: false }],
    };
    setCachedJourneyPointRooms('abc', value);
    expect(getCachedJourneyPointRooms('abc')).toEqual(value);

    cleanSpecificAuthStorage();

    expect(getCachedJourneyPointRooms('abc')).toBeUndefined();
  });
});
