import { describe, expect, it } from 'vitest';
import { isVisitUrlValue, visitDetailPath, visitDiagnosisPath } from './visitPaths';

describe('visit paths', () => {
  it('builds the detail and diagnosis paths from the serial', () => {
    expect(visitDetailPath(7)).toBe('/visits/7');
    expect(visitDiagnosisPath(7)).toBe('/visits/7/diagnosis');
  });

  it.each([undefined, null, 0, -1])('returns no path for a serial of %s', (serial) => {
    expect(visitDetailPath(serial)).toBeNull();
    expect(visitDiagnosisPath(serial)).toBeNull();
  });
});

describe('isVisitUrlValue', () => {
  it.each(['12', '90071992547409931'])('accepts %s', (value) => {
    expect(isVisitUrlValue(value)).toBe(true);
  });

  it.each(['0', '007', '-1', '1.5', '12abc', '', ' 12', '12\n', undefined])('rejects %j', (value) => {
    expect(isVisitUrlValue(value)).toBe(false);
  });
});
