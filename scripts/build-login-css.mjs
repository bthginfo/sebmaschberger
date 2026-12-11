#!/usr/bin/env node
// Writes src/styles/admin-login.css: the rules of the CMS stylesheets that can apply to the sign-in page.
//
// The CMS layout loads every stylesheet of the workspace. The sign-in page shows one form, so it has its
// own layout (src/app/(cms-login)/admin/login/layout.tsx) with this extract. The rules keep their order, so the page
// looks the same with the extract as with the full stylesheets. Nothing is written by hand: after a change to a CMS
// stylesheet or to the sign-in page, run `npm run styles:login`; tests/admin-bundle-boundaries.test.ts fails until
// the file is current.
//
//   node scripts/build-login-css.mjs           writes the file
//   node scripts/build-login-css.mjs --check   exits with 1 when the file is out of date
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const loginStylesheetFile = 'src/styles/admin-login.css';
const workspaceLayout = 'src/app/admin/layout.tsx';

/**
 * Every class the sign-in page can render (src/components/admin/admin-login.tsx with Field, Input, Button, IconButton
 * and Notice from admin-ui.tsx and the language switch). The test renders the page in each of its states and compares.
 */
export const loginClasses = [
  'cms-root',
  'cms-app--glass',
  'cms-login',
  'cms-login-brand',
  'cms-brand-sub',
  'cms-login-language',
  'cms-language-switch',
  'cms-login-panel',
  'cms-login-mark',
  'cms-login-note',
  'cms-field',
  'cms-label',
  'cms-input',
  'cms-password',
  'cms-icon-button',
  'cms-button',
  'cms-button--primary',
  'cms-spin',
  'cms-notice',
  'cms-notice--info',
  'cms-notice--error',
  'cms-text-link',
];

/** The stylesheets of the CMS layout, in the order the layout imports them. */
export function workspaceStylesheets() {
  const layout = readFileSync(path.join(root, workspaceLayout), 'utf8');
  return [...layout.matchAll(/^import "([^"]+\.css)";$/gm)].map(([, source]) =>
    source.startsWith('@/')
      ? path.posix.join('src', source.slice(2))
      : path.posix.join(path.posix.dirname(workspaceLayout), source),
  );
}

/** Position after the block, string or comment that starts at `start`. */
function skip(css, start) {
  const open = css[start];
  if (open === '"' || open === "'") {
    for (let at = start + 1; at < css.length; at++) {
      if (css[at] === '\\') at++;
      else if (css[at] === open) return at + 1;
    }
    return css.length;
  }
  if (css.startsWith('/*', start)) {
    const end = css.indexOf('*/', start + 2);
    return end < 0 ? css.length : end + 2;
  }
  return start + 1;
}

/** Top-level rules of a stylesheet or of the body of @media: { prelude, body } without comments. */
function rules(css) {
  const found = [];
  let prelude = '';
  for (let at = 0; at < css.length;) {
    const char = css[at];
    if (char === '"' || char === "'" || css.startsWith('/*', at)) {
      const end = skip(css, at);
      if (char !== '/') prelude += css.slice(at, end);
      at = end;
    } else if (char === '{') {
      let depth = 1;
      let end = at + 1;
      while (end < css.length && depth) {
        const inner = css[end];
        if (inner === '"' || inner === "'" || css.startsWith('/*', end)) {
          end = skip(css, end);
          continue;
        }
        if (inner === '{') depth++;
        else if (inner === '}') depth--;
        end++;
      }
      found.push({ prelude: prelude.trim(), body: css.slice(at + 1, end - 1) });
      prelude = '';
      at = end;
    } else if (char === ';') {
      // @import and @charset have no block; the CMS stylesheets use neither.
      if (prelude.trim()) throw new Error(`Statement without a block is not supported: ${prelude.trim()}`);
      prelude = '';
      at++;
    } else {
      prelude += char;
      at++;
    }
  }
  if (prelude.trim()) throw new Error(`Unfinished rule: ${prelude.trim().slice(0, 80)}`);
  return found;
}

/** Splits at commas outside brackets and strings. */
function list(text) {
  const parts = [];
  let depth = 0;
  let part = '';
  for (let at = 0; at < text.length; at++) {
    const char = text[at];
    if (char === '"' || char === "'") {
      const end = skip(text, at);
      part += text.slice(at, end);
      at = end - 1;
      continue;
    }
    if (char === '(' || char === '[') depth++;
    else if (char === ')' || char === ']') depth--;
    if (char === ',' && !depth) {
      parts.push(part.trim());
      part = '';
    } else part += char;
  }
  if (part.trim()) parts.push(part.trim());
  return parts;
}

/**
 * Whether a selector can match on the sign-in page. It cannot when it needs an id (the page sets none for styling) or
 * a class the page never renders. Elements, attributes and states always count as possible, so the extract errs on
 * the side of keeping a rule.
 */
function reachable(selector, allowed) {
  let plain = '';
  for (let at = 0; at < selector.length; at++) {
    const char = selector[at];
    if (char === '[') {
      let end = at + 1;
      while (end < selector.length && selector[end] !== ']')
        end = selector[end] === '"' || selector[end] === "'" ? skip(selector, end) : end + 1;
      at = end;
      continue;
    }
    const pseudo = char === ':' ? /^::?([\w-]+)\(/.exec(selector.slice(at)) : null;
    if (pseudo) {
      let depth = 1;
      let end = at + pseudo[0].length;
      const start = end;
      while (end < selector.length && depth) {
        if (selector[end] === '(') depth++;
        else if (selector[end] === ')') depth--;
        end++;
      }
      const inner = selector.slice(start, end - 1);
      // :is(a, b) needs one of its alternatives; :not() never needs a class; :nth-child() and others carry no class.
      if (['is', 'where', 'has', 'matches', '-webkit-any'].includes(pseudo[1])) {
        if (!list(inner).some(option => reachable(option, allowed))) return false;
      }
      at = end - 1;
      continue;
    }
    plain += char;
  }
  if (/#[\w-]/.test(plain)) return false;
  return [...plain.matchAll(/\.(-?[_a-zA-Z][\w-]*)/g)].every(match => allowed.has(match[1]));
}

const nested = /^@(media|supports|container|layer)\b/;

function extract(css, allowed, keyframes) {
  const kept = [];
  for (const rule of rules(css)) {
    if (/^@keyframes\b/.test(rule.prelude)) {
      keyframes.set(rule.prelude.replace(/^@keyframes\s+/, ''), rule.body);
    } else if (nested.test(rule.prelude)) {
      const inner = extract(rule.body, allowed, keyframes);
      if (inner.length) kept.push(`${rule.prelude} {\n${inner.join('\n')}\n}`);
    } else if (rule.prelude.startsWith('@')) {
      // @font-face, @property, @page: global, kept as written.
      kept.push(`${rule.prelude} {${rule.body}}`);
    } else {
      const selectors = list(rule.prelude).filter(selector => reachable(selector, allowed));
      if (selectors.length) kept.push(`${selectors.join(',\n')} {${rule.body.replace(/\/\*[\s\S]*?\*\//g, '')}}`);
    }
  }
  return kept;
}

export async function loginStylesheet() {
  const prettier = await import('prettier');
  const allowed = new Set(loginClasses);
  const sheets = workspaceStylesheets();
  if (!sheets.length) throw new Error(`${workspaceLayout} imports no stylesheets.`);
  const parts = [];
  const keyframes = new Map();
  for (const sheet of sheets) {
    const kept = extract(readFileSync(path.join(root, sheet), 'utf8'), allowed, keyframes);
    if (kept.length) parts.push(`/* ${path.posix.basename(sheet)} */\n${kept.join('\n')}`);
  }
  const body = parts.join('\n');
  // Animations are kept when a rule of the extract names them.
  const animations = [...keyframes]
    .filter(([name]) => new RegExp(`animation[^;{}]*[\\s:,]${name}\\b`).test(body))
    .map(([name, frames]) => `@keyframes ${name} {${frames}}`);
  const header = [
    '/*',
    ' * Generated by scripts/build-login-css.mjs (npm run styles:login). Do not edit.',
    ' * The rules of the CMS stylesheets that can apply to the sign-in page, in their original order.',
    ' */',
  ].join('\n');
  const options = (await prettier.resolveConfig(path.join(root, loginStylesheetFile))) ?? {};
  return prettier.format([header, body, ...animations].join('\n'), { ...options, parser: 'css' });
}

async function main() {
  const css = await loginStylesheet();
  const target = path.join(root, loginStylesheetFile);
  if (process.argv.includes('--check')) {
    let current = '';
    try {
      current = readFileSync(target, 'utf8');
    } catch {}
    if (current !== css) {
      console.error(`${loginStylesheetFile} is out of date. Run: npm run styles:login`);
      process.exit(1);
    }
    console.log(`${loginStylesheetFile} is current.`);
  } else {
    writeFileSync(target, css);
    console.log(`${loginStylesheetFile}: ${css.length} bytes from ${workspaceStylesheets().length} stylesheets.`);
  }
}

// No top-level await: the test loads this file through a CommonJS transform.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  main().catch(error => {
    console.error(error);
    process.exit(1);
  });
