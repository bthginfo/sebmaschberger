import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

// Sebastian Maschberger keeps editor uploads in the private Blob store. Visitors only receive images that a published,
// visible section, product or post uses; those may be cached for a short time. A signed-in request can be for a draft
// image and must never be stored.
const route = readFileSync('src/app/api/editor-media/[file]/route.ts', 'utf8');

test('editor media: anonymous requests only see published images', () => {
  assert.match(route, /if \(!session\) \{[\s\S]*?if \(!visible\) return new Response\(null, \{ status: 404 \}\);/);
});

test('editor media: drafts stay out of every cache, published images expire within an hour', () => {
  const cache = route.match(/const cache = session \? '([^']+)' : '([^']+)';/);
  assert(cache, 'cache header depends on the session');
  assert.equal(cache[1], 'private, no-store');
  const shared = Number(cache[2].match(/s-maxage=(\d+)/)?.[1]);
  assert(shared > 0 && shared <= 3600, cache[2]);
  assert.doesNotMatch(cache[2], /immutable|stale-while-revalidate/);
});
