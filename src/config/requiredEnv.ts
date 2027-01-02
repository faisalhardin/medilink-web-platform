import type { ConfigEnv, Plugin, ResolvedConfig } from 'vite';

// Config the app cannot work without. Add a name here to have it checked.
const REQUIRED_ENV = [
  'VITE_GOOGLE_CLIENT_ID',
  'VITE_MEDILINK_API_BASE_URL',
];

export function findMissingEnv(env: Record<string, string | undefined>): string[] {
  return REQUIRED_ENV.filter((name) => !env[name]?.trim());
}

/** Warns at build and dev server start, naming each required value that is missing or empty. */
export function requiredEnvPlugin() {
  return {
    name: 'required-env',
    // Vitest (mode "test") and `vite preview` load vite.config.ts too, but need no check.
    apply: (_config, { mode, isPreview }: ConfigEnv) => mode !== 'test' && !isPreview,
    configResolved({ env, logger }: Pick<ResolvedConfig, 'env' | 'logger'>) {
      const missing = findMissingEnv(env);
      if (missing.length > 0) {
        logger.warn(`\nWARNING: required config is missing or empty: ${missing.join(', ')}\n`);
      }
    },
  } satisfies Plugin;
}
