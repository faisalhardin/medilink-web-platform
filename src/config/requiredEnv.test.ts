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
  function resolveWith(command: 'build' | 'serve', env: Record<string, string>) {
    const warn = vi.fn<Logger['warn']>();
    let error: string | undefined;
    try {
      requiredEnvPlugin().configResolved({ command, env, logger: { warn } as unknown as Logger });
    } catch (e) {
      error = (e as Error).message;
    }
    return { warnings: warn.mock.calls.map(([message]) => message), error };
  }

  it.each([
    ['unset', {}],
    ['empty', { [GOOGLE]: '' }],
    ['whitespace-only', { [GOOGLE]: ' \t ' }],
  ])('fails a build when the client ID is %s, without printing any value', (_case, env) => {
    const { warnings, error } = resolveWith('build', { ...env, [API]: 'http://sentinel.test' });
    expect(error).toContain(GOOGLE);
    expect(error).toContain('required for the build');
    expect(error).not.toContain('sentinel.test');
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(GOOGLE);
    expect(warnings[0]).not.toContain(API);
    expect(warnings[0]).not.toContain('sentinel.test');
  });

  it('still warns about the API address when a build fails with both missing', () => {
    const { warnings, error } = resolveWith('build', {});
    expect(error).toContain(GOOGLE);
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(GOOGLE);
    expect(warnings[0]).toContain(API);
  });

  it('only warns in a build when just the API address is missing', () => {
    const { warnings, error } = resolveWith('build', { [GOOGLE]: 'sentinel-id' });
    expect(error).toBeUndefined();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(API);
    expect(warnings[0]).not.toContain(GOOGLE);
    expect(warnings[0]).not.toContain('sentinel-id');
  });

  it('stays silent in a build when all are set', () => {
    expect(resolveWith('build', { [GOOGLE]: 'a', [API]: 'http://x' })).toEqual({
      warnings: [],
      error: undefined,
    });
  });

  it('warns once and does not fail the dev server when both are missing', () => {
    const { warnings, error } = resolveWith('serve', {});
    expect(error).toBeUndefined();
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toContain(GOOGLE);
    expect(warnings[0]).toContain(API);
  });

  it('runs for build and dev, not for Vitest or preview', () => {
    const { apply } = requiredEnvPlugin();
    expect(apply({}, { command: 'build', mode: 'production' })).toBe(true);
    expect(apply({}, { command: 'serve', mode: 'development' })).toBe(true);
    expect(apply({}, { command: 'serve', mode: 'test' })).toBe(false);
    expect(apply({}, { command: 'serve', mode: 'production', isPreview: true })).toBe(false);
  });
});
