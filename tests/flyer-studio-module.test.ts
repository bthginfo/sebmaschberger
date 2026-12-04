import test, { before } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// The Flyer Studio is an optional module, off by default. Tested through the real API route with stand-ins for
// "server-only", next/headers (a cookie jar) and next/cache, and an empty temporary data directory (never .data):
// switched off there is no route, no font and no navigation entry; switched on, owners and the editorial team create,
// save (with revision check), duplicate, rename and delete flyers, and only same-origin writes are accepted.

const repository = process.cwd();
const source = (file: string) => readFileSync(path.join(repository, file), 'utf8');
const serverOnly = pathToFileURL(path.resolve('node_modules/server-only/empty.js')).href;
const root = mkdtempSync(path.join(tmpdir(), 'ws-flyer-studio-'));
process.on('exit', () => rmSync(root, { recursive: true, force: true }));
const stub = (name: string, code: string) => { writeFileSync(path.join(root, name), code); return pathToFileURL(path.join(root, name)).href; };
const nextHeaders = stub('next-headers.cjs', 'const jar=globalThis.__flyerCookies=new Map();exports.cookies=async()=>({has:name=>jar.has(name),get:name=>jar.has(name)?{name,value:jar.get(name)}:undefined,set:(name,value)=>{jar.set(name,value);},delete:name=>{jar.delete(name);}});exports.headers=async()=>new Headers();');
const nextCache = stub('next-cache.cjs', 'exports.unstable_cache=fn=>fn;exports.revalidateTag=()=>{};exports.revalidatePath=()=>{};');
registerHooks({
  resolve: (specifier, context, next) => specifier === 'server-only' ? { url: serverOnly, shortCircuit: true }
    : specifier === 'next/headers' ? { url: nextHeaders, shortCircuit: true }
      : specifier === 'next/cache' ? { url: nextCache, shortCircuit: true } : next(specifier, context),
});
// The fonts are read relative to the project; the data lives in the temporary directory.
writeFileSync(path.join(root, 'package.json'), '{}');
process.chdir(root);
const jar = () => (globalThis as unknown as { __flyerCookies: Map<string, string> }).__flyerCookies;

type FlyerRoute = typeof import('../src/app/api/admin/flyers/[[...operation]]/route');
let route: FlyerRoute;
let db: typeof import('../src/lib/db');
let owner = '';

async function signIn(role: 'owner' | 'editor' | 'shop') {
  const { createSession, authConfig } = await import('../src/lib/auth');
  jar().clear();
  if (role === 'owner') await createSession(await authConfig());
  else {
    const account = { login: role, name: role === 'editor' ? 'Redaktion' : 'Shop', role, version: crypto.randomUUID(), changedAt: new Date().toISOString(), enabled: true, hash: 'x' };
    await db.setRecord('staff-accounts', role, account);
    await createSession(account, role);
  }
  return jar().get('ws_admin_session')!;
}
async function setModule(enabled: boolean) {
  const state = await db.getState();
  const draft = structuredClone(state.draft);
  draft.config.modules = { ...draft.config.modules, flyerStudio: { enabled } };
  await db.saveDraft(draft, state.revision);
}
async function call(method: string, pathname: string, body?: unknown, options: { origin?: string; session?: string } = {}) {
  const headers: Record<string, string> = { origin: options.origin ?? 'http://localhost' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  jar().clear(); if (options.session) jar().set('ws_admin_session', options.session);
  const handler = route[method as 'GET'];
  const response = await handler(new Request('http://localhost' + pathname, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) }));
  const type = response.headers.get('content-type') ?? '';
  return { status: response.status, type, body: type.includes('json') ? await response.json() : await response.arrayBuffer() };
}

before(async () => {
  const { hashPassword } = await import('../src/lib/security');
  process.env.ADMIN_INITIAL_PASSWORD_HASH = await hashPassword('flyer-test-passwort');
  db = await import('../src/lib/db');
  await db.getState();
  // Font files are part of the project; the route reads them from the working directory.
  process.chdir(repository);
  route = await import('../src/app/api/admin/flyers/[[...operation]]/route');
  process.chdir(root);
  owner = await signIn('owner');
});

test('the module is off by default: no route, no fonts, no navigation entry', async () => {
  const { seedContent } = await import('../src/data/seed');
  const { flyerStudioEnabledIn } = await import('../src/lib/flyers/server');
  assert.equal(flyerStudioEnabledIn(seedContent.config), false, 'new websites start without the Flyer Studio');
  assert.equal((await call('GET', '/api/admin/flyers', undefined, { session: owner })).status, 404);
  assert.equal((await call('GET', '/api/admin/flyers/fonts/inter-400-normal.ttf', undefined, { session: owner })).status, 404);
  assert.equal((await call('POST', '/api/admin/flyers', { name: 'x', doc: {} }, { session: owner })).status, 404);
  assert.equal((await call('GET', '/api/admin/flyers')).status, 404, 'without a session the route does not exist either');
  // The page and the navigation follow the saved module switch.
  assert.match(source('src/app/admin/flyers/page.tsx'), /if \(!flyerStudioEnabledIn\(await getDraftConfig\(\)\)\) notFound\(\);/);
  const app = source('src/components/admin/admin-app.tsx');
  assert.match(app, /const flyersEnabled = \(owner \|\| role === "editor"\) && data\.state\.draft\.config\.modules\?\.flyerStudio\?\.enabled === true;/);
  // Navigation, tour and help guides follow workspaceViewVisible: only the saved switch shows the area, never to the shop team.
  const { workspaceViewVisible } = await import('../src/lib/team/permissions');
  const on = { flyerStudio: { enabled: true } }, off = { flyerStudio: { enabled: false } };
  assert.equal(workspaceViewVisible('owner', 'flyers', {}, {}), false, 'no navigation entry without the module');
  assert.equal(workspaceViewVisible('owner', 'flyers', on, off), false, 'a switch that is not saved yet does not count');
  assert.equal(workspaceViewVisible('owner', 'flyers', on, on), true);
  assert.equal(workspaceViewVisible('editor', 'flyers', on, on), true);
  assert.equal(workspaceViewVisible('shop', 'flyers', on, on), false);
  assert.match(app, /const visibleNav = nav\.filter\(item => workspaceViewVisible\(role, item\.id, content\.config\.modules, data\.state\.draft\.config\.modules\)\)/);
  assert.match(app, /if \(next === "flyers" && dataRef\.current\?\.state\.draft\.config\.modules\?\.flyerStudio\?\.enabled !== true\) return false;/);
  assert.match(app, /\{view === "flyers" && flyersEnabled && <FlyerStudioLoader /);
  assert.match(source('src/components/admin/workspace-navigation.tsx'), /"documents", "flyers"/, 'listed under „Tagesgeschäft“');
});

test('the CMS bundle loads no Flyer Studio code, dictionary, PDF or QR library until the module is opened', () => {
  const code = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const staticImports = (text: string) => [...code(text).matchAll(/^\s*(?:import|export)\s+(?!type\b)(?:[^'";]*?\sfrom\s*)?['"]([^'"]+)['"]/gm)].map(match => match[1]);
  const resolve = (from: string, specifier: string) => {
    const base = specifier.startsWith('@/') ? path.join('src', specifier.slice(2)) : specifier.startsWith('.') ? path.join(path.dirname(from), specifier) : null;
    if (!base) return null;
    for (const candidate of [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts')]) if (existsSync(path.join(repository, candidate)) && statSync(path.join(repository, candidate)).isFile()) return candidate;
    return null;
  };
  const files = new Set<string>(); const packages = new Set<string>(); const queue = ['src/app/admin/page.tsx', 'src/app/admin/flyers/page.tsx', 'src/components/admin/admin-app.tsx'];
  while (queue.length) {
    const file = queue.pop()!; if (files.has(file) || file.endsWith('.css') || file.endsWith('.json')) continue; files.add(file);
    for (const specifier of staticImports(source(file))) { const target = resolve(file, specifier); if (target) queue.push(target); else if (!specifier.startsWith('.') && !specifier.startsWith('@/')) packages.add(specifier); }
  }
  const studio = [...files].filter(file => file.startsWith('src/components/admin/flyers/') || file.startsWith('src/lib/flyers/') || file.endsWith('flyers.en.ts'));
  assert.deepEqual(studio, ['src/lib/flyers/enabled.ts'], 'only the dependency-free module check is a static import');
  assert(![...packages].some(name => name === 'qrcode' || name.startsWith('pdf-lib') || name.startsWith('@pdf-lib')), [...packages].join(', '));
  assert.match(source('src/components/admin/flyer-studio-loader.tsx'), /dynamic\(\(\) => import\("\.\/flyers\/flyer-studio"\), \{ ssr: false/);
  // Fonts stay out of public/ and reach the build output only through the module's own route.
  assert(!existsSync(path.join(repository, 'public/flyer-fonts')));
  assert.match(source('next.config.ts'), /outputFileTracingIncludes: \{[^}]*'\/api\/admin\/flyers\/[^']+': \['\.\/src\/assets\/flyer-fonts\/\*\*\/\*'\],/);
  const fonts = readdirSync(path.join(repository, 'src/assets/flyer-fonts')).filter(name => name.endsWith('.ttf'));
  assert(fonts.length >= 100 && fonts.length <= 140, `${fonts.length} font files`);
});

test('switched on: owners and editors create, save with revision check, duplicate, rename and delete flyers', async () => {
  await setModule(true);
  const { buildTemplate, FLYER_TEMPLATES } = await import('../src/lib/flyers/templates');
  const { officeFromConfig } = await import('../src/lib/flyers/brand');
  const config = (await db.getState()).draft.config;
  const doc = buildTemplate(FLYER_TEMPLATES.find(template => template.id === 'aushang-oeffnungszeiten')!, { office: officeFromConfig(config, { language: 'de', logo: null }), images: [] });
  assert.equal((await call('GET', '/api/admin/flyers')).status, 401, 'a session is required');
  const shop = await signIn('shop');
  assert.equal((await call('GET', '/api/admin/flyers', undefined, { session: shop })).status, 403, 'the shop team has no access');
  const created = await call('POST', '/api/admin/flyers', { name: 'Aushang', doc, templateId: 'aushang-oeffnungszeiten', language: 'de' }, { session: owner });
  assert.equal(created.status, 201, JSON.stringify(created.body));
  const flyer = (created.body as { flyer: { id: string; revision: number; createdByName: string } }).flyer;
  assert.equal(flyer.revision, 1); assert.equal(flyer.createdByName, 'Inhaber');
  assert.equal((await call('POST', '/api/admin/flyers', { name: 'Fremd', doc }, { session: owner, origin: 'https://other.invalid' })).status, 403, 'cross-origin writes are refused');
  assert.equal((await call('POST', '/api/admin/flyers', { name: 'Kaputt', doc: { ...doc, type: 'wickelfalz' } }, { session: owner })).status, 400, 'panels must match the format');
  assert.equal((await call('POST', '/api/admin/flyers', { name: 'Fremdbild', doc: { ...doc, panels: [{ ...doc.panels[0], background: { color: '#ffffff', image: { src: 'https://example.org/a.jpg', natural: { w: 10, h: 10 }, crop: { zoom: 1, x: 0.5, y: 0.5 }, opacity: 1 } } }] } }, { session: owner })).status, 400, 'images come from the media library only');
  const editor = await signIn('editor');
  const listed = await call('GET', '/api/admin/flyers', undefined, { session: editor });
  assert.equal(listed.status, 200);
  assert.deepEqual((listed.body as { flyers: { id: string }[] }).flyers.map(entry => entry.id), [flyer.id]);
  const saved = await call('PUT', '/api/admin/flyers/item', { id: flyer.id, revision: 1, name: 'Aushang Sommer', doc }, { session: editor });
  assert.equal(saved.status, 200); assert.equal((saved.body as { revision: number }).revision, 2);
  const stale = await call('PUT', '/api/admin/flyers/item', { id: flyer.id, revision: 1, doc }, { session: owner });
  assert.equal(stale.status, 409, 'a save from an older revision is refused');
  assert.match((stale.body as { error: string }).error, /inzwischen von \{name\} geändert/);
  assert.deepEqual((stale.body as { messages: { values: { name: string } }[] }).messages[0].values, { name: 'Redaktion' });
  assert.equal((await call('PUT', '/api/admin/flyers/item', { id: flyer.id, revision: 1, doc, force: true }, { session: owner })).status, 200, 'a deliberate overwrite is possible');
  const blank = (await import('../src/lib/flyers/schema')).blankDocument('a5-1');
  assert.equal((await call('PUT', '/api/admin/flyers/item', { id: flyer.id, revision: 3, doc: blank }, { session: owner })).status, 400, 'the format stays');
  const copy = await call('POST', '/api/admin/flyers/duplicate', { id: flyer.id, copyLabel: 'Kopie' }, { session: owner });
  assert.equal(copy.status, 201); assert.equal((copy.body as { flyer: { name: string } }).flyer.name, 'Aushang Sommer (Kopie)');
  const renamed = await call('PATCH', '/api/admin/flyers', { id: flyer.id, name: 'Aushang Herbst' }, { session: owner });
  assert.equal((renamed.body as { flyer: { name: string } }).flyer.name, 'Aushang Herbst');
  const loaded = await call('GET', `/api/admin/flyers/item?id=${flyer.id}`, undefined, { session: owner });
  assert.equal((loaded.body as { flyer: { doc: { type: string } } }).flyer.doc.type, 'a4-1');
  assert.equal((await call('DELETE', '/api/admin/flyers', { id: flyer.id }, { session: owner })).status, 200);
  assert.equal((await call('GET', `/api/admin/flyers/item?id=${flyer.id}`, undefined, { session: owner })).status, 404);
  const activity = (await db.listRecords<{ action: string }>('admin-activity')).map(entry => entry.action);
  assert(activity.includes('flyer.created') && activity.includes('flyer.deleted'));
});

test('switched on: fonts are served privately, only known files, and images only from the media library', async () => {
  const font = await call('GET', '/api/admin/flyers/fonts/inter-400-normal.ttf', undefined, { session: owner });
  assert.equal(font.status, 200); assert.equal(font.type, 'font/ttf');
  assert.equal(new DataView(font.body as ArrayBuffer).getUint32(0), 0x00010000, 'a TrueType file');
  const preview = await call('GET', '/api/admin/flyers/fonts/preview/inter.woff2', undefined, { session: owner });
  assert.equal(preview.status, 200); assert.equal(preview.type, 'font/woff2');
  for (const file of ['%2e%2e%2f%2e%2e%2f.env.local', 'inter-450-normal.ttf', 'LICENSE.txt', 'preview/inter-400-normal.ttf', 'preview%2f..%2fLICENSE.txt', 'comic-sans-400-normal.ttf']) assert.equal((await call('GET', '/api/admin/flyers/fonts/' + file, undefined, { session: owner })).status, 404, file);
  assert.equal((await call('GET', '/api/admin/flyers/fonts/inter-400-normal.ttf')).status, 401);
  assert.equal((await call('GET', '/api/admin/flyers/asset?src=' + encodeURIComponent('https://example.org/a.jpg'), undefined, { session: owner })).status, 400);
  // A flyer that uses a media library image keeps it from being deleted there.
  const { hasLocalMediaReference } = await import('../src/lib/media-references');
  assert(hasLocalMediaReference({ state: {}, records: { 'flyers:x': { doc: { panels: [{ elements: [{ src: '/api/media/local/a.webp' }] }] } } } }, { id: 'a', url: '/api/media/local/a.webp' }));
  await setModule(false);
  assert.equal((await call('GET', '/api/admin/flyers/fonts/inter-400-normal.ttf', undefined, { session: owner })).status, 404, 'switching off removes the route again');
});

test('the module is wired like the other optional modules: generator flag, briefing, manifest, settings, help and search', async () => {
  const manifest = JSON.parse(source('template.manifest.json'));
  assert.deepEqual(manifest.activation.modules['flyer-studio'], { policy: 'brief', flag: 'flyer-studio', guide: 'docs/flyer-studio.md', use: manifest.activation.modules['flyer-studio'].use });
  assert(manifest.implemented.includes('flyer-studio') && manifest.optionalModules['flyer-studio']);
  const { scaffoldFeatureModules, parseFeatures } = await import('../scripts/lib/starter-features.mjs');
  assert.equal(scaffoldFeatureModules['flyer-studio'], 'flyerStudio');
  assert.deepEqual(parseFeatures('flyer-studio'), ['flyer-studio']);
  const { normalizeBrief } = await import('../scripts/lib/scaffold.mjs');
  assert.deepEqual(normalizeBrief({ projectName: 'Druckerei', modules: { flyerStudio: true } }).modules, { flyerStudio: { enabled: true } });
  const { websiteSchema } = await import('../src/lib/validation');
  const { projectPublicSiteConfig } = await import('../src/lib/public-projection');
  const { seedContent } = await import('../src/data/seed');
  const content = structuredClone(seedContent); content.config.modules = { ...content.config.modules, flyerStudio: { enabled: true } };
  assert(websiteSchema.safeParse(content).success, 'the switch is part of the saved draft');
  assert.equal(projectPublicSiteConfig(content.config).modules?.flyerStudio, undefined, 'the public site does not learn about the module');
  assert.match(source('src/lib/team/permissions.ts'), /'restaurant-menu', 'flyers'/, 'the editorial team may use it');
  assert.match(source('src/components/admin/site-settings.tsx'), /Flyer Studio aktivieren/);
  assert.match(source('src/components/admin/guided-tour.tsx'), /view: "flyers", area: "Flyer Studio"/, 'Help explains the area when it is available');
  assert.match(source('src/components/admin/admin-app.tsx'), /id: "flyers:new", label: adminText\("Neuen Flyer gestalten"\)/, 'quick search');
});
