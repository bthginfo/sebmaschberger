/* Scene HTML (custom html, element layer): sanitized; text elements indexed (data-k) for inline edits, all elements (data-e) for moving/deleting.
   Layer keys carry the prefix "L" so both can live on one slide. */
function customTemplate(html, prefix = '') {
  const tpl = document.createElement('template');
  tpl.innerHTML = String(html || '');
  sanitizeTree(tpl.content);
  let k = 0;
  let e = 0;
  const walk = (el, inText) => {
    for (const child of Array.from(el.children)) {
      const tag = child.tagName.toLowerCase();
      if (tag === 'style') continue;
      child.setAttribute('data-e', prefix + String(e++));
      if (tag === 'svg') continue;
      const ownText = Array.from(child.childNodes).some(node => node.nodeType === 3 && node.nodeValue.trim());
      if (!inText && (tag === 'img' || tag === 'video' || child.hasAttribute('data-img') || ownText)) child.setAttribute('data-k', prefix + String(k++));
      walk(child, inText || ownText);
    }
  };
  walk(tpl.content, false);
  return tpl;
}

function sceneHTML(source, r, prefix = '') {
  const tpl = customTemplate(source, prefix);
  filterLangNodes(tpl.content);
  tpl.content.querySelectorAll('img[src^="asset:"]').forEach(img => {
    const url = resolveImage(img.getAttribute('src'), r.assets);
    if (url) img.setAttribute('src', url);
    else img.removeAttribute('src');
  });
  tpl.content.querySelectorAll('video').forEach(video => {
    const found = resolveMedia(video.getAttribute('src'), r.assets);
    if (found?.video) video.setAttribute('src', found.url);
    else video.removeAttribute('src');
    ['muted', 'loop', 'playsinline'].forEach(name => video.setAttribute(name, ''));
    video.removeAttribute('autoplay');
  });
  tpl.content.querySelectorAll('style').forEach(style => style.remove());
  return tpl.innerHTML;
}

const customHTML = (slide, r) => sceneHTML(slide.html, r);
const sceneFamily = k => (String(k).startsWith('L') ? 'layer' : 'html');

/** Writes an edit back into the scene html: change(el) mutates the indexed element. Structural changes hit every language variant. */
function patchCustom(slide, k, change, attr = 'data-k', fields = null) {
  const family = sceneFamily(k);
  const prefix = family === 'layer' ? 'L' : '';
  let done = false;
  for (const field of fields || [family, ...Object.keys(slide).filter(key => key.startsWith(`${family}@`))]) {
    const tpl = customTemplate(slide[field] ?? slide[family], prefix);
    const el = tpl.content.querySelector(`[${attr}="${k}"]`);
    if (!el) continue;
    change(el);
    tpl.content.querySelectorAll('[data-k], [data-e]').forEach(node => {
      node.removeAttribute('data-k');
      node.removeAttribute('data-e');
    });
    slide[field] = tpl.innerHTML;
    done = true;
  }
  return done;
}

const KEYFRAMES_RE = /@(-webkit-)?keyframes\s+([\w-]+)\s*\{((?:[^{}]*\{[^{}]*\})*[^{}]*)\}/g;

/** Wraps CSS in a scope via nesting; keyframes move to the top level (renamed per slide when suffix is set). */
function scopeCss(source, scope, suffix) {
  let css = brandCss(sanitizeCss(source)).css.trim();
  if (!css) return '';
  const frames = [];
  const names = [];
  css = css.replace(KEYFRAMES_RE, (_, prefix, name, body) => {
    names.push(name);
    frames.push(`@keyframes ${suffix ? `${name}-${suffix}` : name}{${body}}`);
    return '';
  });
  if (suffix) for (const name of names) css = css.replace(new RegExp(`(animation(?:-name)?\\s*:[^;{}]*?)\\b${name}\\b`, 'g'), `$1${name}-${suffix}`);
  return `${frames.join('\n')}\n${scope}{${lightCss(css)}}`;
}

function scopedCss(slide, uidValue) {
  const inline = (String(slide.html || '').match(/<style[^>]*>([\s\S]*?)<\/style>/gi) || []).map(block => block.replace(/<\/?style[^>]*>/gi, '')).join('\n');
  return scopeCss(`${slide.css || ''}\n${inline}`, `.kn-slide[data-uid="${uidValue}"]`, uidValue);
}

/** Deck-wide CSS from the head block: own components shared by all slides. */
function deckCss(meta) {
  return scopeCss(meta.css || '', '.kn-slide', null);
}

/** Turns one slide into markup, its build count and scoped CSS. */
function renderSlide(slide, opt) {
  const def = LAYOUTS[slide.layout] || LAYOUTS.bullets;
  const mode = slide.build === 'all' || slide.build === 'step' ? slide.build : def.mode;
  const r = makeRenderer(slide, opt);
  r.step = mode === 'step';
  let html = def.render(slide, r, opt.ctx);
  if (slide.layer) html += `<div class="kn-layer">${sceneHTML(slide.layer, r, 'L')}</div>`;
  let builds = 1;
  for (const match of html.matchAll(/data-at="(\d+)"/g)) builds = Math.max(builds, Number(match[1]) + 1);
  for (const match of html.matchAll(/data-until="(\d+)"/g)) builds = Math.max(builds, Number(match[1]) + 1);
  if (Number(slide.builds) > builds) builds = Math.min(Number(slide.builds), 30);
  const css = slide.layout === 'custom' || slide.css || slide.html ? scopedCss(slide, slide._uid) : '';
  return { html, builds, css };
}

