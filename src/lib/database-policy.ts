import path from 'node:path';

export function useRemoteDatabase(env: Record<string, string | undefined>): boolean {
  if (!env.DATABASE_URL) return false;
  if (env.NODE_ENV === 'development' || env.NODE_ENV === 'test') return env.WS_USE_REMOTE_DATABASE === '1';
  return true; // Explicit maintenance and migration scripts.
}

/**
 * A Vercel preview deployment without `DATABASE_URL` (a pull request of a project whose database is connected to
 * production only): it shows the seed content read-only instead of failing its build. Nothing is written, the CMS
 * login is closed. Production is unaffected: without a database it still answers with an error.
 */
export function previewWithoutDatabase(env: Record<string, string | undefined>): boolean {
  return Boolean(env.VERCEL) && env.VERCEL_ENV === 'preview' && !env.DATABASE_URL;
}

/**
 * Local installations without their own Blob store keep editor uploads in `.data/media`.
 * Hosted deployments (VERCEL) and remote databases always use the website's own Blob store.
 */
export function useLocalMediaStore(env: Record<string, string | undefined>, remoteDatabase: boolean): boolean {
  return !env.BLOB_READ_WRITE_TOKEN && !env.VERCEL && !remoteDatabase;
}

/**
 * Folder of a local installation's data, normally `.data` in the project. `WS_LOCAL_DATA_DIR` points one process at a
 * copy instead, e.g. the throw-away CMS of `npm run help:capture` (scripts/help-guides/sandbox.mjs). Hosted
 * deployments (VERCEL) never use it.
 */
export function localDataDirectory(env: Record<string, string | undefined> = process.env, cwd = process.cwd()): string {
  return env.WS_LOCAL_DATA_DIR && !env.VERCEL ? path.resolve(env.WS_LOCAL_DATA_DIR) : path.join(cwd, '.data');
}
