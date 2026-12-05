#!/usr/bin/env node
// Brings one or more starter releases into a customer website. Run it inside the customer repository:
//
//   node <starter>/scripts/apply-starter-release.mjs <starter folder | git URL> [--from 1.58.4] [--to 1.58.6]
//
// Every changed starter file is merged three ways (starter before, the website's file, starter after). The website's
// content, project notes, media, environment files and local data are never touched, and package.json/package-lock.json
// keep the website's own name and version. See docs/starter-update.md.
import { spawnSync } from 'node:child_process';
import { chmod, lstat, mkdir, mkdtemp, readFile, realpath, rm, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const MANIFEST = 'template.manifest.json';
const PACKAGE_FILES = ['package.json', 'package-lock.json'];
/** Paths that belong to the website, not to the starter. A release never changes them, whatever its diff says. */
const protectedRules = [
  [/^src\/data\/content\.json$/, 'Inhalte der Website'],
  [/^project\//, 'Projektunterlagen'],
  [/^public\/media\//, 'Medien der Website'],
  [/(?:^|\/)\.env(?!\.example$)[^/]*$/, 'Umgebungsdatei'],
  [/(?:^|\/)\.data(?:\/|$)/, 'lokale Daten'],
  [/(?:^|\/)(?:\.git|\.vercel|node_modules)(?:\/|$)/, 'gehört nicht zum Starter'],
];
export function protectedReason(relative) {
  return protectedRules.find(([pattern]) => pattern.test(relative))?.[1] ?? null;
}
const regularPath = relative => !relative.split('/').some(part => !part || part === '.' || part === '..' || /[\\:\x00-\x1f]/.test(part));

function git(cwd, args, { allowed = [0], input } = {}) {
  const result = spawnSync('git', args, { cwd, input, maxBuffer: 256 * 1024 * 1024, windowsHide: true });
  if (result.error) throw result.error;
  if (!allowed.includes(result.status)) throw new Error(result.stderr.toString('utf8').trim() || `git ${args[0]} ist fehlgeschlagen.`);
  return result;
}
const gitText = (cwd, args) => git(cwd, args).stdout.toString('utf8').trim();
const blob = (cwd, hash) => git(cwd, ['cat-file', 'blob', hash]).stdout;
const isBinary = bytes => bytes.subarray(0, 8000).includes(0);

/** Every release of the starter: the commit that set this version in template.manifest.json, oldest first. */
export function starterReleases(starter, ref = 'HEAD') {
  const commits = gitText(starter, ['log', '--reverse', '--format=%H', ref, '--', MANIFEST]).split('\n').filter(Boolean);
  const releases = [];
  for (const commit of commits) {
    let version;
    try { version = JSON.parse(gitText(starter, ['show', `${commit}:${MANIFEST}`])).version; } catch { continue; }
    if (typeof version === 'string' && !releases.some(release => release.version === version)) releases.push({ version, commit });
  }
  return releases;
}

function resolvePoint(starter, releases, value, label) {
  const release = releases.find(entry => entry.version === value);
  if (release) return { commit: release.commit, name: release.version };
  const found = git(starter, ['rev-parse', '--verify', '--quiet', `${value}^{commit}`], { allowed: [0, 1, 128] });
  if (found.status !== 0) throw new Error(`${label} „${value}“ ist weder eine Version des Starters noch ein Commit. Bekannte Versionen enden bei ${releases.at(-1)?.version ?? '–'}.`);
  const commit = found.stdout.toString('utf8').trim();
  return { commit, name: commit.slice(0, 9) };
}

function changedFiles(starter, from, to) {
  const fields = git(starter, ['diff-tree', '-r', '-z', '--no-renames', from, to]).stdout.toString('utf8').split('\0');
  const files = [];
  for (let index = 0; index + 1 < fields.length; index += 2) {
    const [oldMode, newMode, oldHash, newHash] = fields[index].replace(/^:/, '').split(' ');
    files.push({ relative: fields[index + 1], oldMode, newMode, oldHash: /^0+$/.test(oldHash) ? null : oldHash, newHash: /^0+$/.test(newHash) ? null : newHash });
  }
  return files.sort((a, b) => a.relative.localeCompare(b.relative));
}

/** package.json and package-lock.json: the starter's name and version are replaced by the website's before merging. */
function withIdentity(relative, bytes, identity) {
  if (!bytes || !identity || !PACKAGE_FILES.includes(relative)) return bytes;
  const text = bytes.toString('utf8');
  let value;
  try { value = JSON.parse(text); } catch { return bytes; }
  if (JSON.stringify(value, null, 2) + '\n' !== text) return bytes; // unusual formatting: merge the text as it is
  for (const target of [value, relative === 'package-lock.json' ? value.packages?.[''] : null]) {
    if (!target) continue;
    for (const key of ['name', 'version']) if (key in target && identity[key] !== undefined) target[key] = identity[key];
  }
  return Buffer.from(JSON.stringify(value, null, 2) + '\n');
}

async function current(project, relative) {
  const absolute = path.join(project, relative);
  let info;
  try { info = await lstat(absolute); } catch (error) { if (error.code === 'ENOENT' || error.code === 'ENOTDIR') return { exists: false }; throw error; }
  if (!info.isFile()) return { exists: true, irregular: true };
  return { exists: true, bytes: await readFile(absolute) };
}

async function insideProject(project, relative) {
  let folder = path.dirname(path.join(project, relative));
  for (;;) {
    try { const real = await realpath(folder); return real === project || real.startsWith(project + path.sep); }
    catch (error) { if (error.code !== 'ENOENT') throw error; folder = path.dirname(folder); }
  }
}

async function mergeText(work, base, ours, theirs, labels) {
  const names = ['ours', 'base', 'theirs'].map(name => path.join(work, name));
  await Promise.all([writeFile(names[0], ours), writeFile(names[1], base), writeFile(names[2], theirs)]);
  const result = git(work, ['merge-file', '-p', '--diff3', '-L', labels[0], '-L', labels[1], '-L', labels[2], ...names], { allowed: [...Array(128).keys()] });
  return { bytes: result.stdout, conflicts: result.status };
}

/**
 * Merges the starter's changes between two commits into the project folder.
 * Returns what happened per file; with `dryRun` nothing is written.
 */
async function applyRange({ starter, project, from, to, labels, dryRun, work, identity }) {
  const outcome = { applied: [], unchanged: [], conflicts: [], skipped: [] };
  for (const change of changedFiles(starter, from, to)) {
    const { relative } = change;
    const reason = protectedReason(relative);
    if (reason) { outcome.skipped.push({ file: relative, reason }); continue; }
    if (!regularPath(relative) || !(await insideProject(project, relative))) { outcome.skipped.push({ file: relative, reason: 'unzulässiger Pfad' }); continue; }
    const modes = [change.oldHash && change.oldMode, change.newHash && change.newMode].filter(Boolean);
    if (modes.some(mode => !['100644', '100755'].includes(mode))) { outcome.conflicts.push({ file: relative, reason: 'Verknüpfung oder Untermodul, bitte von Hand übernehmen' }); continue; }
    const base = withIdentity(relative, change.oldHash ? blob(starter, change.oldHash) : null, identity);
    const theirs = withIdentity(relative, change.newHash ? blob(starter, change.newHash) : null, identity);
    const mine = await current(project, relative);
    if (mine.irregular) { outcome.conflicts.push({ file: relative, reason: 'im Projekt keine normale Datei' }); continue; }
    const ours = mine.exists ? mine.bytes : null;
    const absolute = path.join(project, relative);
    const write = async bytes => {
      if (dryRun) return;
      await mkdir(path.dirname(absolute), { recursive: true });
      await writeFile(absolute, bytes);
      if (change.newMode === '100755') await chmod(absolute, 0o755);
    };
    if (base && theirs && base.equals(theirs)) { outcome.unchanged.push({ file: relative, reason: 'nur Name oder Version' }); continue; }
    if (!theirs) { // removed in the starter
      if (!ours) outcome.unchanged.push({ file: relative, reason: 'bereits entfernt' });
      else if (base && ours.equals(base)) { if (!dryRun) await unlink(absolute); outcome.applied.push({ file: relative, action: 'entfernt' }); }
      else outcome.conflicts.push({ file: relative, reason: 'im Starter entfernt, im Projekt verändert; Datei bleibt' });
      continue;
    }
    if (ours && ours.equals(theirs)) { outcome.unchanged.push({ file: relative, reason: 'bereits auf dem neuen Stand' }); continue; }
    if (!base) { // new in the starter
      if (!ours) { await write(theirs); outcome.applied.push({ file: relative, action: 'neu' }); continue; }
      if (isBinary(ours) || isBinary(theirs)) { outcome.conflicts.push({ file: relative, reason: 'neu im Starter, im Projekt liegt eine andere Binärdatei; Datei bleibt' }); continue; }
      const merged = await mergeText(work, Buffer.alloc(0), ours, theirs, labels);
      await write(merged.bytes);
      outcome.conflicts.push({ file: relative, reason: 'neu im Starter, im Projekt mit anderem Inhalt vorhanden; Konfliktmarken gesetzt' });
      continue;
    }
    if (!ours) { outcome.conflicts.push({ file: relative, reason: 'im Starter geändert, im Projekt gelöscht; nicht wiederhergestellt' }); continue; }
    if (ours.equals(base)) { await write(theirs); outcome.applied.push({ file: relative, action: 'aktualisiert' }); continue; }
    if (isBinary(ours) || isBinary(base) || isBinary(theirs)) { outcome.conflicts.push({ file: relative, reason: 'Binärdatei auf beiden Seiten geändert; Datei bleibt' }); continue; }
    const merged = await mergeText(work, base, ours, theirs, labels);
    await write(merged.bytes);
    if (merged.conflicts) outcome.conflicts.push({ file: relative, reason: `${merged.conflicts} Konfliktstelle${merged.conflicts === 1 ? '' : 'n'} mit Marken (<<<<<<<) in der Datei` });
    else outcome.applied.push({ file: relative, action: 'zusammengeführt' });
  }
  return outcome;
}

async function readJson(file) {
  try { return JSON.parse(await readFile(file, 'utf8')); } catch { return null; }
}

/**
 * @param {{starter:string, project:string, from?:string, to?:string, ref?:string, mode?:'patch'|'commits', dryRun?:boolean, commit?:boolean, allowDirty?:boolean}} options
 * `starter` is a local git checkout of the starter. Returns the steps with their files and whether everything was applied.
 */
export async function applyStarterRelease({ starter, project, from, to, ref = 'HEAD', mode = 'patch', dryRun = false, commit = false, allowDirty = false }) {
  if (!['patch', 'commits'].includes(mode)) throw new Error('--mode kennt „patch“ und „commits“.');
  project = await realpath(project);
  starter = await realpath(starter);
  const top = await realpath(gitText(project, ['rev-parse', '--show-toplevel']));
  if (top !== project) throw new Error('Bitte im Stammordner des Website-Repositorys ausführen.');
  if (await realpath(gitText(starter, ['rev-parse', '--show-toplevel'])) === project) throw new Error('Starter und Website sind derselbe Ordner.');
  if (!allowDirty && gitText(project, ['status', '--porcelain', '--untracked-files=no'])) throw new Error('Das Website-Repository hat ungespeicherte Änderungen. Bitte zuerst committen oder mit --allow-dirty ausdrücklich zulassen.');
  const releases = starterReleases(starter, ref);
  if (!releases.length) throw new Error(`Im Starter wurde keine Version in ${MANIFEST} gefunden.`);
  const manifest = await readJson(path.join(project, MANIFEST));
  const fromValue = from ?? manifest?.version;
  if (!fromValue) throw new Error(`Die Website nennt in ${MANIFEST} keine Version. Bitte --from angeben.`);
  const start = resolvePoint(starter, releases, fromValue, 'Ausgangsstand');
  const end = to ? resolvePoint(starter, releases, to, 'Zielstand') : { commit: releases.at(-1).commit, name: releases.at(-1).version };
  if (start.commit === end.commit) return { from: start.name, to: end.name, steps: [], complete: true, upToDate: true, conflicts: [], manifestVersion: manifest?.version ?? null };
  if (git(starter, ['merge-base', '--is-ancestor', start.commit, end.commit], { allowed: [0, 1] }).status !== 0) throw new Error(`${start.name} liegt nicht vor ${end.name}. Rückwärts wird nichts angewendet.`);
  const pkg = await readJson(path.join(project, 'package.json'));
  const identity = pkg ? { name: pkg.name, version: pkg.version } : null;
  const ranges = mode === 'commits'
    ? gitText(starter, ['rev-list', '--reverse', '--first-parent', `${start.commit}..${end.commit}`]).split('\n').filter(Boolean)
        .map(hash => ({ from: gitText(starter, ['rev-parse', `${hash}^`]), to: hash, title: `${hash.slice(0, 9)} ${gitText(starter, ['log', '-1', '--format=%s', hash])}` }))
    : [{ from: start.commit, to: end.commit, title: `Starter ${start.name} → ${end.name}` }];
  const work = await mkdtemp(path.join(tmpdir(), 'starter-release-'));
  const steps = [];
  let complete = true;
  try {
    for (const range of ranges) {
      const labels = ['Website', `Starter ${range.from.slice(0, 9)}`, `Starter ${range.to.slice(0, 9)}`];
      const outcome = await applyRange({ starter, project, from: range.from, to: range.to, labels, dryRun, work, identity });
      const step = { ...range, ...outcome };
      steps.push(step);
      if (!dryRun) {
        const clean = outcome.applied.map(entry => entry.file);
        if (clean.length) git(project, ['add', '-A', '--', ...clean]);
        if (commit && !outcome.conflicts.length && clean.length && mode === 'commits') git(project, ['commit', '-q', '-m', `Starter: ${range.title}`]);
      }
      if (outcome.conflicts.length && range !== ranges.at(-1)) { complete = false; step.stoppedHere = true; break; }
    }
  } finally {
    await rm(work, { recursive: true, force: true });
  }
  const conflicts = steps.flatMap(step => step.conflicts);
  // The manifest travels with the merged files. When the range is complete and the manifest merged cleanly, its version
  // is the target's, also when the website had recorded another one before.
  let manifestVersion = manifest?.version ?? null;
  const target = JSON.parse(gitText(starter, ['show', `${end.commit}:${MANIFEST}`])).version;
  if (complete && !conflicts.some(conflict => conflict.file === MANIFEST)) {
    manifestVersion = target;
    if (!dryRun) {
      const file = path.join(project, MANIFEST);
      const text = await readFile(file, 'utf8').catch(() => null);
      const now = text ? JSON.parse(text) : null;
      if (now && now.version !== target) {
        const pattern = /("version"\s*:\s*")[^"]*(")/;
        await writeFile(file, pattern.test(text) ? text.replace(pattern, `$1${target}$2`) : JSON.stringify({ ...now, version: target }, null, 2) + '\n');
      }
      if (now) git(project, ['add', '--', MANIFEST]);
    }
  }
  if (!dryRun && commit && mode === 'patch' && !conflicts.length && gitText(project, ['diff', '--cached', '--name-only'])) git(project, ['commit', '-q', '-m', `Starter ${start.name} → ${end.name}`]);
  const stopped = steps.find(step => step.stoppedHere);
  return { from: start.name, to: end.name, steps, complete, conflicts, manifestVersion, resumeFrom: stopped ? stopped.to : null, unreleased: Number(gitText(starter, ['rev-list', '--count', `${releases.at(-1).commit}..${ref}`])) };
}

const help = `Übernimmt Starter-Versionen in eine Website. Im Repository der Website ausführen:

  node <starter>/scripts/apply-starter-release.mjs <Starter-Ordner | Git-Adresse> [Optionen]

  --from <Version|Commit>  Ausgangsstand (Standard: Version in template.manifest.json der Website)
  --to <Version|Commit>    Zielstand (Standard: neueste Version des Starters)
  --ref <Branch>           Branch des Starters (Standard: HEAD bzw. Standardbranch der Adresse)
  --mode patch|commits     ein Schritt für alles (Standard) oder Commit für Commit
  --commit                 saubere Schritte gleich committen
  --dry-run                nur anzeigen, nichts schreiben
  --allow-dirty            auch mit ungespeicherten Änderungen arbeiten
  --project <Ordner>       Website-Repository (Standard: aktueller Ordner)`;

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    from: { type: 'string' }, to: { type: 'string' }, ref: { type: 'string' }, mode: { type: 'string' }, project: { type: 'string' },
    commit: { type: 'boolean' }, 'dry-run': { type: 'boolean' }, 'allow-dirty': { type: 'boolean' }, help: { type: 'boolean' } } });
  if (values.help || positionals.length !== 1) { console.log(help); if (!values.help) process.exitCode = 1; return; }
  const project = path.resolve(values.project ?? process.cwd());
  let starter = positionals[0], clone;
  const local = await lstat(path.resolve(starter)).then(info => info.isDirectory(), () => false);
  if (local) starter = path.resolve(starter);
  else {
    clone = await mkdtemp(path.join(tmpdir(), 'starter-clone-'));
    console.log(`Hole den Starter von ${starter} …`);
    git(clone, ['clone', '--quiet', '--bare', ...(values.ref ? ['--branch', values.ref] : []), starter, clone]);
    starter = clone;
  }
  try {
    const result = await applyStarterRelease({ starter, project, from: values.from, to: values.to, ref: clone ? 'HEAD' : values.ref, mode: values.mode, dryRun: values['dry-run'], commit: values.commit, allowDirty: values['allow-dirty'] });
    if (result.upToDate) { console.log(`Die Website steht bereits auf ${result.to}.`); return; }
    console.log(`Website-Starter ${result.from} → ${result.to}${values['dry-run'] ? ' (Probelauf, nichts geschrieben)' : ''}`);
    const list = (title, entries, text) => { if (entries.length) { console.log(`\n${title} (${entries.length})`); for (const entry of entries) console.log('  ' + text(entry)); } };
    for (const step of result.steps) {
      if (result.steps.length > 1 || values.mode === 'commits') console.log(`\n── ${step.title}`);
      list('Übernommen', step.applied, entry => `${entry.action.padEnd(15)} ${entry.file}`);
      list('Ohne Änderung', step.unchanged, entry => `${entry.file} · ${entry.reason}`);
      list('Geschützt, nicht angefasst', step.skipped, entry => `${entry.file} · ${entry.reason}`);
      list('Konflikte, von Hand lösen', step.conflicts, entry => `${entry.file} · ${entry.reason}`);
    }
    const count = key => result.steps.reduce((sum, step) => sum + step[key].length, 0);
    console.log(`\nGesamt: ${count('applied')} übernommen, ${count('unchanged')} ohne Änderung, ${count('skipped')} geschützt, ${result.conflicts.length} Konflikte.`);
    if (result.resumeFrom) console.log(`Angehalten nach dem ersten Commit mit Konflikten. Nach dem Lösen und Committen weiter mit: --mode commits --from ${result.resumeFrom}`);
    else if (result.conflicts.length) console.log(`Konflikte lösen, dann ${MANIFEST} prüfen (Version ${result.manifestVersion ?? 'unverändert'}) und committen.`);
    else console.log(`${MANIFEST} steht auf ${result.manifestVersion}. Als Nächstes: npm install, npm run typecheck, npm test, npm run build.`);
    if (result.unreleased && !values.to) console.log(`Hinweis: Der Starter hat ${result.unreleased} Commit(s) nach ${result.to}, die noch keiner Version angehören. Sie wurden nicht übernommen.`);
    if (result.conflicts.length) process.exitCode = 2;
  } finally {
    if (clone) await rm(clone, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => { console.error(error.message); process.exitCode = 1; });
}
