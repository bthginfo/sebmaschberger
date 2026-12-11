#!/usr/bin/env node
/* Builds the offline Presentation Studio (one HTML file) for a brand package.

   node scripts/presentation-kit/build.mjs                                 neutral starter brand → .checks/presentation-studio.html
   node scripts/presentation-kit/build.mjs --brand path/to/brand --out studio.html [--deck deck.txt] [--no-minify] [--report]

   --brand   folder with brand.json (default: src/lib/presentation-studio/brands/neutral)
   --deck    deck script to open (default: the brand's start deck)
   --report  prints sizes and the contrast of the colour tokens */
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { composeStudio } from '../../src/lib/presentation-studio/compose.mjs';
import { readKit, readBrand, NEUTRAL_BRAND_DIR } from '../../src/lib/presentation-studio/kit-files.mjs';

process.stdout.on('error', error => {
  if (error.code !== 'EPIPE') throw error;
});
const args = process.argv.slice(2);
const flag = name => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};

/** esbuild (dev dependency of the starter via tsx) shrinks the engine; without it the engine stays readable. */
function minifier() {
  if (flag('--no-minify')) return null;
  try {
    const esbuild = createRequire(import.meta.url)('esbuild');
    return code =>
      esbuild.transformSync(code, { minify: true, charset: 'utf8', legalComments: 'none', target: 'es2022' }).code;
  } catch {
    console.warn('esbuild nicht gefunden – Engine wird nicht verkleinert.');
    return null;
  }
}

const brandDir = path.resolve(option('--brand', NEUTRAL_BRAND_DIR));
const out = path.resolve(option('--out', '.checks/presentation-studio.html'));
const deckFile = option('--deck', '');
const result = composeStudio({
  kit: readKit(),
  brand: readBrand(brandDir),
  deck: deckFile ? readFileSync(deckFile, 'utf8') : '',
  data: { id: 'studio-blank', start: 'new' },
  options: { minifyJs: minifier() },
});
mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, result.html);
const kb = bytes => `${(bytes / 1024).toFixed(0)} KB`;
console.log(`${result.brand.runtime.name}: ${out} (${kb(result.sizes.total)}, script-src sha256-${result.hash})`);
if (flag('--report')) {
  for (const [part, bytes] of Object.entries(result.sizes)) console.log(`  ${part.padEnd(8)} ${kb(bytes)}`);
  for (const c of result.brand.contrast)
    console.log(
      `  ${c.ratio >= c.min ? 'ok  ' : 'LOW '} ${c.mode.padEnd(5)} ${c.role.padEnd(13)} ${c.ratio.toFixed(2)} (min ${c.min})`,
    );
}
