import { describe, expect, it } from 'vitest';
import {
  visitSatuSehatStatusKey,
  visitSatuSehatStatusLabel,
} from './visitSatuSehatStatus';

const t = (key: string) =>
  key === 'servicePoint.not_ready'
    ? 'Room not set up for SATUSEHAT'
    : key;

describe('visitSatuSehatStatusLabel', () => {
  it('maps encounter_room_not_ready', () => {
    expect(visitSatuSehatStatusKey('encounter_room_not_ready')).toBe(
      'servicePoint.not_ready'
    );
    expect(visitSatuSehatStatusLabel('encounter_room_not_ready', t)).toBe(
      'Room not set up for SATUSEHAT'
    );
  });

  it('unknown status returns the raw code', () => {
    expect(visitSatuSehatStatusKey('totally_unknown')).toBeNull();
    expect(visitSatuSehatStatusLabel('totally_unknown', t)).toBe(
      'totally_unknown'
    );
  });

  it('staff visit.status alone is not a SATUSEHAT label key', () => {
    expect(visitSatuSehatStatusKey('arrived')).toBeNull();
    expect(visitSatuSehatStatusKey('in-progress')).toBeNull();
    expect(visitSatuSehatStatusKey('finished')).toBeNull();
  });

  // TaskCard reads encounter_sync_status only. A visit whose staff-writable
  // status happens to equal encounter_room_not_ready still shows nothing
  // when the sync field is absent (undefined → no key).
  it('absent encounter_sync_status yields no label key', () => {
    expect(visitSatuSehatStatusKey(undefined)).toBeNull();
    expect(visitSatuSehatStatusKey(null)).toBeNull();
  });
});
