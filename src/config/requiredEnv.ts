import type { ConfigEnv, Plugin, ResolvedConfig } from 'vite';

const GOOGLE_CLIENT_ID = 'VITE_GOOGLE_CLIENT_ID';

// Config the app cannot work without. Add a name here to have it checked.
const REQUIRED_ENV = [
  GOOGLE_CLIENT_ID,
  'VITE_MEDILINK_API_BASE_URL',
];

export function findMissingEnv(env: Record<string, string | undefined>): string[] {
  return REQUIRED_ENV.filter((name) => !env[name]?.trim());
}

/**
 * Warns at build and dev server start, naming each required value that is missing or empty.
 * A build then fails if the Google client ID is one of them; the dev server keeps running.
 */
export function requiredEnvPlugin() {
  return {
    name: 'required-env',
    // Vitest (mode "test") and `vite preview` load vite.config.ts too, but need no check.
    apply: (_config, { mode, isPreview }: ConfigEnv) => mode !== 'test' && !isPreview,
    configResolved({ command, env, logger }: Pick<ResolvedConfig, 'command' | 'env' | 'logger'>) {
      const missing = findMissingEnv(env);
      if (missing.length > 0) {
        logger.warn(`\nWARNING: required config is missing or empty: ${missing.join(', ')}\n`);
      }
      if (command === 'build' && missing.includes(GOOGLE_CLIENT_ID)) {
        throw new Error(`${GOOGLE_CLIENT_ID} is required for the build but is missing or empty`);
      }
    },
  } satisfies Plugin;
}
