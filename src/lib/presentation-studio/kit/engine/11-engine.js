/* Engine: state, rendering into the stage, navigation, chrome, presenter view, overview, print. */
const DECK = { meta: {}, slides: [], assets: {} };
const DOC = { id: '', saved: 0, home: '' };
const S = { index: 0, build: 0, builds: 1, edit: false, dirty: false, blank: null, editStep: null };
const UI = {};
let TEMPLATE = '';

const isTyping = target => Boolean(target && target.closest && target.closest('input, textarea, select, [contenteditable="true"]'));

function withUid(slide) {
  Object.defineProperty(slide, '_uid', { value: uid(6), enumerable: false, writable: true });
  Object.defineProperty(slide, '_fit', { value: 0, enumerable: false, writable: true });
  return slide;
}

function loadScript(text) {
  setDeck(parseDeck(text));
}

/** Replaces meta and slides, then refreshes deck-wide CSS/JS and language. */
function setDeck(parsed, slides = parsed.slides.map(withUid)) {
  DECK.meta = parsed.meta;
  DECK.slides = slides;
  if (!DECK.slides.length) DECK.slides.push(withUid({ layout: 'title', ...LAYOUTS.title.sample() }));
  DECK.slides.forEach(ensureSlideId);
  initLanguage();
  applyDeck();
}

/* Deck-wide CSS and JS from the head block, and per-slide scripts ---------------------------- */
const LIB = {};
let deckSource = { css: null, js: null };

function applyDeck() {
  if (deckSource.css !== (DECK.meta.css || '')) {
    deckSource.css = DECK.meta.css || '';
    let style = document.getElementById('kn-deck-style');
    if (!style) {
      style = document.createElement('style');
      style.id = 'kn-deck-style';
      document.head.appendChild(style);
    }
    style.textContent = deckCss(DECK.meta);
  }
  if (deckSource.js !== (DECK.meta.js || '')) {
    deckSource.js = DECK.meta.js || '';
    Object.keys(LIB).forEach(key => delete LIB[key]);
    if (deckSource.js.trim() && codeAllowed(deckSource.js)) {
      try {
        new Function('lib', deckSource.js)(LIB);
      } catch (error) {
        console.warn('Deck-Skript (js im Kopfblock):', error);
      }
    }
  }
}

function toRgba(value, alpha) {
  const text = String(value || '').trim();
  // Unknown values fall back to the accent of the brand (dark stage).
  let [r, g, b] = (typeof brandRgb === 'function' && brandRgb('dark', 'accent')) || [128, 128, 128];
  const hex = text.match(/^#([\da-f]{3}|[\da-f]{6})$/i);
  const rgb = text.match(/rgba?\(([^)]+)\)/i);
  if (hex) {
    const full = hex[1].length === 3 ? hex[1].replace(/./g, ch => ch + ch) : hex[1];
    [r, g, b] = [0, 2, 4].map(i => Number.parseInt(full.slice(i, i + 2), 16));
  } else if (rgb) [r, g, b] = rgb[1].split(',').map(part => Number.parseFloat(part));
  return `rgba(${r},${g},${b},${alpha})`;
}

/** Runs a slide's js with the kit API; returns a controller for build changes and cleanup. */
function attachScript(el, slide, mode) {
  if (!slide.js || !String(slide.js).trim() || !codeAllowed(slide.js)) return null;
  const buildFns = [];
  const leaveFns = [];
  let alive = true;
  const view = () => el.ownerDocument.defaultView || window;
  const colors = {};
  const colorOf = name => colors[name] ?? (colors[name] = view().getComputedStyle(el).getPropertyValue(name).trim());
  const kit = {
    slide: el,
    stage: el.querySelector('.L-custom-stage') || el,
    static: Boolean(mode.static),
    build: mode.build,
    builds: mode.builds,
    lib: LIB,
    $: selector => el.querySelector(selector),
    $$: selector => Array.from(el.querySelectorAll(selector)),
    onBuild: fn => buildFns.push(fn),
    onLeave: fn => leaveFns.push(fn),
    color: colorOf,
    rgba: (name, alpha = 1) => toRgba(colorOf(name), alpha),
    icon: name => icon(name),
    ease: t => 1 - Math.pow(1 - clamp(t, 0, 1), 3),
    loop(fn) {
      if (mode.static) return;
      const start = performance.now();
      let last = start;
      const tick = now => {
        if (!alive || !el.isConnected) return;
        try {
          fn((now - start) / 1000, (now - last) / 1000);
        } catch (error) {
          console.warn('Folien-Skript (loop):', error);
          return;
        }
        last = now;
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
    tween(ms, fn) {
      if (mode.static) {
        fn(1);
        return;
      }
      const start = performance.now();
      const tick = now => {
        if (!alive) return;
        const p = clamp((now - start) / ms, 0, 1);
        fn(kit.ease(p));
        if (p < 1) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    },
  };
  try {
    new Function('kit', slide.js)(kit);
  } catch (error) {
    console.warn(`Folien-Skript (Folie ${DECK.slides.indexOf(slide) + 1}):`, error);
  }
  const ctrl = {
    build(build) {
      kit.build = build;
      buildFns.forEach(fn => {
        try {
          fn(build);
        } catch (error) {
          console.warn('Folien-Skript (onBuild):', error);
        }
      });
    },
    leave() {
      alive = false;
      leaveFns.forEach(fn => {
        try {
          fn();
        } catch {
          /* ignore */
        }
      });
    },
  };
  ctrl.build(mode.build);
  return ctrl;
}

function chapterList() {
  const list = [];
  let label = '';
  DECK.slides.forEach((slide, index) => {
    const view = localized(slide);
    const next = view.layout === 'chapter' ? view.title || view.chapter : view.chapter;
    if (next && next !== label) {
      label = String(next).replace(/[*=`]/g, '');
      list.push({ label, index });
    }
  });
  return list;
}

function chapterAt(index) {
  const list = chapterList().filter(chapter => chapter.index <= index);
  return list.length ? list[list.length - 1].label : localized(DECK.meta).subtitle || '';
}

function renderCtx(index) {
  const chapterNo = DECK.slides.slice(0, index + 1).filter(slide => slide.layout === 'chapter').length;
  return { index, lang: UI_LANG, chapters: chapterList(), chapterNo };
}

/** A slide as a DOM section (usable in this document, the presenter window and print). */
function slideElement(index, opt = {}) {
  const slide = DECK.slides[index];
  return slideElementFor(slide, index, { ...opt, fit: opt.fit ?? fitFor(slide, index) });
}

/** Light or dark: the slide's own mode, else the deck's (head block), else dark. */
function slideMode(slide) {
  const own = String(slide?.mode || '').trim().toLowerCase();
  if (own === 'light' || own === 'dark') return own;
  return String(DECK.meta.mode || '').trim().toLowerCase() === 'light' ? 'light' : 'dark';
}

function slideElementFor(slide, index, opt = {}) {
  const out = renderSlide(localized(slide), { edit: opt.edit, static: opt.static, assets: DECK.assets, ctx: renderCtx(index) });
  const light = slideMode(slide) === 'light';
  const el = document.createElement('section');
  el.className = `kn-slide ${light ? 'kn-mode-light' : 'kn-mode-dark'}`;
  el.dataset.uid = slide._uid;
  el.dataset.layout = slide.layout;
  el.setAttribute('aria-roledescription', 'slide');
  if (opt.fit && opt.fit !== 1) el.style.setProperty('--fit', String(opt.fit));
  el.innerHTML = out.html + (out.css ? `<style>${out.css}</style>` : '');
  enhance(el);
  if (light) lightInline(el);
  applyTweaks(el, slide);
  const builds = applyAnims(el, slide) ? countBuilds(el, slide) : out.builds;
  return { el, builds };
}

