// A throw-away CMS for the screenshots of the Help guides: a copy of this website's content and media with fictitious
// accounts, served by the existing production build on its own port. The project's own .data folder, database,
// Blob store, mail server and push devices are never used. See docs/help-guides.md.
import { spawn } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomBytes, randomUUID, scrypt } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');

/** The people in the screenshots. Fictitious; they only exist in the throw-away copy. */
export const demoAccounts = {
  owner: { role: 'owner' },
  editor: { login: 'redaktion.beispiel', name: 'Alex Beispiel', role: 'editor' },
};

/**
 * Records the copy keeps: media and the site settings. Everything else (enquiries, bookings, orders, newsletter
 * recipients, club members, analytics, sessions, push devices, team accounts, connected services) stays out, so no
 * real person's data can appear in a picture and nothing is sent anywhere.
 */
const keptCollections = ['media', 'settings'];

/** Playwright from the project, else from NODE_PATH, PLAYWRIGHT_MODULES or /opt/node22/lib/node_modules. */
export function loadPlaywright() {
  const places = [
    path.join(root, 'package.json'),
    ...[
      process.env.PLAYWRIGHT_MODULES,
      ...(process.env.NODE_PATH || '').split(path.delimiter),
      '/opt/node22/lib/node_modules',
    ]
      .filter(Boolean)
      .map(dir => path.join(dir, 'noop.js')),
  ];
  for (const place of places) {
    try {
      return createRequire(place)('playwright');
    } catch {
      /* next place */
    }
  }
  throw new Error(
    'Playwright wurde nicht gefunden. Installieren Sie es (npm i -D playwright && npx playwright install chromium) oder setzen Sie PLAYWRIGHT_MODULES auf den Ordner, der „playwright“ enthält.',
  );
}

function hash(password) {
  const salt = randomBytes(24).toString('base64url');
  return new Promise((resolve, reject) =>
    scrypt(password, salt, 64, (error, key) =>
      error ? reject(error) : resolve(`scrypt:v1:${salt}:${key.toString('base64url')}`),
    ),
  );
}

async function readJson(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

/** The content to start from: the local data of this project, a content backup („Inhalte sichern“) or the seed. */
async function sourceState({ data, content }) {
  if (content) {
    const backup = await readJson(content);
    if (backup?.format !== 'ws-content-backup-v1' || !backup.draft || !backup.published)
      throw new Error(`${content} ist keine Inhaltssicherung aus „Inhalte sichern“.`);
    const at = backup.exportedAt || new Date().toISOString();
    return {
      store: {
        state: {
          draft: backup.draft,
          published: backup.published,
          revision: 1,
          updatedAt: at,
          publishedAt: at,
          revisions: [],
        },
        records: {},
      },
    };
  }
  const folder = data ?? path.join(root, '.data');
  if (existsSync(path.join(folder, 'cms.json')))
    return { store: await readJson(path.join(folder, 'cms.json')), folder };
  if (data) throw new Error(`Unter ${data} liegt keine cms.json.`);
  // No local data yet: the seed of src/data, as on the first start of a new project.
  const seed = await readJson(path.join(root, 'src/data/content.json'));
  const at = new Date().toISOString();
  return {
    store: {
      state: { draft: seed, published: seed, revision: 1, updatedAt: at, publishedAt: at, revisions: [] },
      records: {},
    },
  };
}

/**
 * Builds the copy: content, media files and settings without mail credentials, plus the fictitious accounts with
 * random passwords. `setup(store)` may change it further (a guide switches on its module, for example).
 */
export async function prepareData({ data, content, setup } = {}) {
  const { store, folder } = await sourceState({ data, content });
  const directory = await mkdtemp(path.join(tmpdir(), 'website-help-'));
  if (folder && existsSync(path.join(folder, 'media')))
    await cp(path.join(folder, 'media'), path.join(directory, 'media'), { recursive: true });
  const records = {};
  for (const [key, value] of Object.entries(store.records ?? {}))
    if (keptCollections.includes(key.split(':')[0])) records[key] = value;
  const settings = records['settings:site'] ?? {};
  records['settings:site'] = {
    retentionDays: 365,
    storageRegion: 'fra1',
    databaseRegion: 'fra1',
    siteUrl: 'http://localhost:3000',
    ...settings,
    onboardingComplete: true,
    smtp: { enabled: false, host: '', port: 465, secure: true, user: '', from: '', to: '', password: '' },
  };
  const at = new Date().toISOString();
  const passwords = { owner: randomBytes(18).toString('base64url'), editor: randomBytes(18).toString('base64url') };
  records['auth:admin'] = { hash: await hash(passwords.owner), version: randomUUID(), changedAt: at };
  const editor = demoAccounts.editor;
  records[`staff-accounts:${editor.login}`] = {
    login: editor.login,
    name: editor.name,
    role: editor.role,
    enabled: true,
    version: randomUUID(),
    changedAt: at,
    hash: await hash(passwords.editor),
  };
  const copy = { state: { ...store.state, revisions: [] }, records };
  await setup?.(copy);
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, 'cms.json'), JSON.stringify(copy), { mode: 0o600 });
  return { directory, passwords };
}

async function waitFor(url, child, timeout = 90000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    if (child.exitCode !== null) throw new Error(`Der Server wurde beendet (Code ${child.exitCode}).`);
    try {
      const response = await fetch(url, { redirect: 'manual' });
      if (response.status < 500) return;
    } catch {
      /* not yet */
    }
    await new Promise(resolve => setTimeout(resolve, 400));
  }
  throw new Error(`Der Server unter ${url} hat nicht rechtzeitig geantwortet.`);
}

/** Variables of the throw-away server: its own secrets, no database, Blob store, mail, payments, AI or queues. */
function serverEnv(dataDirectory, ownerHash) {
  const blank = [
    'DATABASE_URL',
    'WS_USE_REMOTE_DATABASE',
    'BLOB_READ_WRITE_TOKEN',
    'PRIVATE_COMMERCE_BLOB_READ_WRITE_TOKEN',
    'PRIVATE_SOCIAL_BLOB_READ_WRITE_TOKEN',
    'STRIPE_SECRET_KEY',
    'STRIPE_WEBHOOK_SECRET',
    'OPENAI_API_KEY',
    'ANTHROPIC_API_KEY',
    'CMS_AI_PROVIDER',
    'VERCEL',
    'VERCEL_ENV',
  ];
  return {
    ...process.env,
    ...Object.fromEntries(blank.map(key => [key, ''])),
    // .env.local of the project is not read: the copy must not reach the website's own services.
    __NEXT_PROCESSED_ENV: 'true',
    NODE_ENV: 'production',
    NEXT_TELEMETRY_DISABLED: '1',
    WS_LOCAL_DATA_DIR: dataDirectory,
    AUTH_SECRET: randomBytes(48).toString('base64url'),
    CRON_SECRET: randomBytes(40).toString('base64url'),
    ADMIN_INITIAL_PASSWORD_HASH: ownerHash,
    SMTP_ENABLED: 'false',
    COMMERCE_CHECKOUT_ENABLED: '0',
    SOCIAL_PUBLISHING_QUEUE_ENABLED: '0',
  };
}

/**
 * A copy of the production build to serve the throw-away CMS from. `next start` writes regenerated pages and its data
 * cache into the build folder; with a copy, the project's own .next keeps its state and the copy starts with empty
 * caches, so the CMS shows the copied content only. Remove it with `close()`.
 */
export async function prepareRuntime() {
  if (!existsSync(path.join(root, '.next', 'BUILD_ID')))
    throw new Error('Es gibt noch keinen Production-Build. Führen Sie zuerst „npm run build“ aus.');
  const directory = await mkdtemp(path.join(tmpdir(), 'website-help-app-'));
  await cp(path.join(root, '.next'), path.join(directory, '.next'), {
    recursive: true,
    filter: source => !['cache', 'trace'].includes(path.relative(path.join(root, '.next'), source)),
  });
  // src/ holds files that routes read at runtime and a deployment traces into their functions (outputFileTracingIncludes):
  // the fonts of the Flyer Studio and the kit of the Presentation Studio.
  for (const entry of ['node_modules', 'public', 'src', 'package.json', 'package-lock.json', 'tsconfig.json'])
    if (existsSync(path.join(root, entry))) await symlink(path.join(root, entry), path.join(directory, entry));
  await cp(path.join(root, 'next.config.ts'), path.join(directory, 'next.config.ts'));
  return { directory, close: () => rm(directory, { recursive: true, force: true }) };
}

/** Starts `next start` on the copy of the data, from a copy of the build (prepareRuntime) or the project itself. */
export async function startServer({ port = 3491, dataDirectory, ownerHash, runtime = root, log = 'ignore' }) {
  if (!existsSync(path.join(runtime, '.next', 'BUILD_ID')))
    throw new Error('Es gibt noch keinen Production-Build. Führen Sie zuerst „npm run build“ aus.');
  const bin = path.join(root, 'node_modules', 'next', 'dist', 'bin', 'next');
  const child = spawn(process.execPath, [bin, 'start', '--hostname', '127.0.0.1', '-p', String(port)], {
    cwd: runtime,
    env: serverEnv(dataDirectory, ownerHash),
    stdio: ['ignore', log, log],
    detached: true,
  });
  const base = `http://127.0.0.1:${port}`;
  try {
    await waitFor(base + '/admin/login', child);
  } catch (error) {
    stop(child);
    throw error;
  }
  return { base, child, stop: () => stop(child) };
}

function stop(child) {
  if (child.exitCode !== null) return;
  // `next start` runs next-server as a child; ending the whole process group ends both.
  try {
    process.kill(-child.pid, 'SIGTERM');
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      /* gone */
    }
  }
}

/** Signs in through the API and returns the cookies for a browser context (without Secure, for plain http). */
export async function signIn(base, account, password) {
  const body = account === 'owner' ? { password } : { password, login: demoAccounts[account].login };
  const response = await fetch(base + '/api/admin/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: base },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Anmeldung fehlgeschlagen (${response.status}): ${await response.text()}`);
  const token = /ws_admin_session=([^;]+)/.exec(response.headers.getSetCookie().join('; '))?.[1];
  if (!token) throw new Error('Die Anmeldung hat kein Sitzungs-Cookie geliefert.');
  const { hostname } = new URL(base);
  return [
    {
      name: 'ws_admin_session',
      value: token,
      domain: hostname,
      path: '/',
      httpOnly: true,
      secure: false,
      sameSite: 'Strict',
    },
    {
      name: 'ws_admin_signed_in',
      value: '1',
      domain: hostname,
      path: '/',
      httpOnly: false,
      secure: false,
      sameSite: 'Strict',
    },
  ];
}

/** Everything at once: data copy, server, sign-in. `close()` ends the server and removes the copy. */
export async function openSandbox({ port, data, content, setup, account = 'owner', runtime, log } = {}) {
  const { directory, passwords } = await prepareData({ data, content, setup });
  let server;
  try {
    const store = await readJson(path.join(directory, 'cms.json'));
    server = await startServer({
      port,
      dataDirectory: directory,
      ownerHash: store.records['auth:admin'].hash,
      runtime,
      log,
    });
    const cookies = await signIn(server.base, account, passwords[account]);
    return {
      base: server.base,
      cookies,
      passwords,
      directory,
      signIn: other => signIn(server.base, other, passwords[other]),
      close: async () => {
        server.stop();
        await new Promise(resolve => setTimeout(resolve, 400));
        await rm(directory, { recursive: true, force: true });
      },
    };
  } catch (error) {
    server?.stop();
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}
