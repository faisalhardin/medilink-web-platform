import { describe, expect, it, vi } from 'vitest';
import type { Logger } from 'vite';
import { findMissingEnv, requiredEnvPlugin } from './requiredEnv';

const GOOGLE = 'VITE_GOOGLE_CLIENT_ID';
const API = 'VITE_MEDILINK_API_BASE_URL';

describe('findMissingEnv', () => {
  it('returns nothing when all are set', () => {
    expect(findMissingEnv({ [GOOGLE]: 'a', [API]: 'http://x' })).toEqual([]);
  });

  it('reports an unset value', () => {
    expect(findMissingEnv({ [GOOGLE]: 'a' })).toEqual([API]);
  });

  it('reports an empty value', () => {
    expect(findMissingEnv({ [GOOGLE]: '', [API]: 'http://x' })).toEqual([GOOGLE]);
  });

  it('reports a whitespace-only value', () => {
    expect(findMissingEnv({ [GOOGLE]: 'a', [API]: ' \t ' })).toEqual([API]);
  });

  it('reports several missing at once, in list order', () => {
    expect(findMissingEnv({ [API]: '', [GOOGLE]: ' ' })).toEqual([GOOGLE, API]);
  });
});

describe('requiredEnvPlugin', () => {
  function warningsFor(env: Record<string, string>) {
    const warn = vi.fn<Logger['warn']>();
    requiredEnvPlugin().configResolved({ env, logger: { warn } as unknown as Logger });
    return warn.mock.calls.map(([message]) => message);
  }

  it('warns once with every missing name', () => {
    const warnings = warningsFor({});
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(GOOGLE);
    expect(warnings[0]).toContain(API);
  });

  it('names only the missing value and never prints a value', () => {
    const warnings = warningsFor({ [API]: 'http://sentinel.test' });
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(GOOGLE);
    expect(warnings[0]).not.toContain(API);
    expect(warnings[0]).not.toContain('sentinel.test');
  });

  it('stays silent when all are set', () => {
    expect(warningsFor({ [GOOGLE]: 'a', [API]: 'http://x' })).toEqual([]);
  });

  it('runs for build and dev, not for Vitest or preview', () => {
    const { apply } = requiredEnvPlugin();
    expect(apply({}, { command: 'build', mode: 'production' })).toBe(true);
    expect(apply({}, { command: 'serve', mode: 'development' })).toBe(true);
    expect(apply({}, { command: 'serve', mode: 'test' })).toBe(false);
    expect(apply({}, { command: 'serve', mode: 'production', isPreview: true })).toBe(false);
  });
});
