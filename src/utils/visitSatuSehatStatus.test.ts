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
});
