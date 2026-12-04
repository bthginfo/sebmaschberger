/* PowerPoint export (menu → Als PowerPoint exportieren): every slide is rebuilt from native, editable PowerPoint
   objects on a master generated from the brand package – text boxes in the brand fonts (embedded), shapes with gradients, borders
   and shadows, pictures, vector icons, groups, the click builds as animations, morph transitions and speaker notes.
   Only paint PowerPoint cannot draw (blur, glow, 3D, masks, pseudo elements) becomes a picture; the browser renders
   those parts itself through SVG foreignObject. Runs offline without AI; nothing leaves the computer.
   Small files: decoration right on the stage goes into the slide's background JPEG, blurred parts are stored at the
   resolution their blur leaves, and identical pictures are one media part for all slides.
   Master, layouts, theme and embedded fonts come from 36-pptx-master.js (brand package and @font-face data). */
const PX_EMU = 6350; // per CSS pixel on the 1920 × 1080 canvas (33.867 cm wide)
const PX_NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"';
const PX_XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
// Paint that is hidden while one part is rendered on its own (foreignObject passes).
const PX_ISO_CSS = `html,body{background:transparent!important;margin:0}
.kn-xport .kn-backdrop i{animation:none!important}
.pp-bg .kn-canvas,.pp-bg .kn-canvas *{visibility:hidden!important}
.pp-iso,.pp-iso *{visibility:hidden!important}
.pp-iso [data-pp-on]{visibility:visible!important}
.pp-iso [data-pp-on] *{visibility:hidden!important}
.pp-iso [data-pp-on][data-pp-deep] *{visibility:visible!important}
.pp-iso [data-pp-on]:not([data-pp-deep]){-webkit-text-fill-color:transparent!important;-webkit-text-stroke-width:0!important;text-shadow:none!important}
.pp-iso [data-pp-on]:not([data-pp-deep])::before,.pp-iso [data-pp-on]:not([data-pp-deep])::after{-webkit-text-fill-color:currentcolor!important}`;

const pxEsc = text => String(text).replace(/[&<>"]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
const pxE = px => Math.round(px * PX_EMU);
const pxB64 = text => Uint8Array.from(atob(text), ch => ch.charCodeAt(0));
const pxPipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
const pxWait = ms => new Promise(resolve => setTimeout(resolve, ms));
const pxFrame = () => new Promise(resolve => requestAnimationFrame(() => resolve()));

/* Menu entry ------------------------------------------------------------------------------------- */
async function exportPptx() {
  commitActiveEdit();
  if (!window.CompressionStream || !window.DecompressionStream) {
    toast(T('Dieser Browser kann keine PowerPoint-Datei erzeugen. Bitte Edge oder Chrome verwenden.', 'This browser cannot create PowerPoint files. Please use Edge or Chrome.'), 6000);
    return;
  }
  const modal = openModal(
    `<div class="kn-xp"><header class="kn-modal-head"><div><strong>${esc(T('Als PowerPoint exportieren', 'Export as PowerPoint'))}</strong><span class="kn-ppt-sub">${esc(T('Jede Folie wird aus echten PowerPoint-Objekten nachgebaut – Texte, Formen, Bilder und Animationen bleiben bearbeitbar. Alles passiert auf diesem Rechner.', 'Every slide is rebuilt from real PowerPoint objects – texts, shapes, pictures and animations stay editable. Everything happens on your computer.'))}</span></div></header>
    <div class="kn-xp-body"><div class="kn-xp-bar"><i></i></div><p class="kn-ppt-status">${esc(T('Bereite vor …', 'Preparing …'))}</p></div>
    <footer class="kn-modal-foot"><button type="button" class="kn-btn" data-xp-cancel>${esc(L('cancel'))}</button></footer></div>`,
    'is-xp',
  );
  const status = modal.querySelector('.kn-ppt-status');
  const bar = modal.querySelector('.kn-xp-bar i');
  const job = { cancelled: false };
  modal.querySelector('[data-xp-cancel]').addEventListener('click', () => {
    job.cancelled = true;
    closeModal();
  });
  const progress = (done, total, text) => {
    bar.style.width = `${Math.round((done / Math.max(total, 1)) * 100)}%`;
    status.textContent = text;
  };
  try {
    const blob = await buildPptx(progress, job);
    if (job.cancelled) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `${slug(localized(DECK.meta).title || DECK.meta.title || 'praesentation')}.pptx`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 20000);
    closeModal();
    toast(T('PowerPoint-Datei erstellt.', 'PowerPoint file created.'), 3200);
  } catch (error) {
    if (job.cancelled) return;
    console.warn('PowerPoint-Export:', error);
    status.textContent = T('Der Export ist fehlgeschlagen. Bitte in Edge oder Chrome erneut versuchen.', 'The export failed. Please try again in Edge or Chrome.');
    status.classList.add('is-error');
  }
}

/* Export pipeline -------------------------------------------------------------------------------- */
async function buildPptx(progress = () => {}, job = {}) {
  const lang = LANG.active || UI_LANG;
  await pxLoadFaces();
  const host = pxHost();
  const metrics = new Map();
  const media = new Map();
  const slides = [];
  try {
    const css = pxDocumentCss(host);
    for (let index = 0; index < DECK.slides.length; index += 1) {
      if (job.cancelled) throw new Error('cancelled');
      progress(index, DECK.slides.length + 1, T(`Folie ${index + 1} von ${DECK.slides.length} …`, `Slide ${index + 1} of ${DECK.slides.length} …`));
      await pxFrame();
      slides.push(await pxSlide(host, index, css, metrics, media));
    }
    progress(DECK.slides.length, DECK.slides.length + 1, T('Schreibe PowerPoint-Datei …', 'Writing PowerPoint file …'));
    await pxFrame();
    return await pxPackage(slides, media, lang, metrics);
  } finally {
    host.remove();
  }
}

/** Off-screen copy of the presentation canvas at 1920 × 1080 (scale 1), so measurements are in slide pixels. */
function pxHost() {
  const root = document.createElement('div');
  root.className = 'kn is-presenting is-capture kn-xport';
  root.setAttribute('aria-hidden', 'true');
  root.style.cssText = 'position:fixed;left:-40000px;top:0;width:1920px;height:1080px;pointer-events:none';
  root.innerHTML = '<div class="kn-backdrop"><i></i><i></i></div><div class="kn-stage"><div class="kn-canvas kn-static" style="top:0;left:0;transform:none"><div class="kn-chrome"></div><main class="kn-viewport"></main></div></div>';
  document.body.appendChild(root);
  return root;
}

/** The document's whole cascade (minus the host), split so passes can be serialized into an SVG image. */
function pxDocumentCss(host) {
  return Array.from(document.querySelectorAll('style'))
    .filter(style => !host.contains(style))
    .map(style => style.textContent)
    .join('\n');
}

async function pxSlide(host, index, css, metrics, media) {
  const slide = DECK.slides[index];
  const light = slideMode(slide) === 'light';
  host.classList.toggle('is-light', light);
  host.querySelector('.kn-chrome').innerHTML = chromeHTML(index, true);
  const viewport = host.querySelector('.kn-viewport');
  viewport.innerHTML = '';
  const { el, builds } = slideElement(index, { static: true });
  applyBuild(el, builds - 1);
  viewport.appendChild(el);
  attachScript(el, slide, { static: true, build: builds - 1, builds });
  await Promise.all(Array.from(host.querySelectorAll('img')).map(img => (img.complete ? null : img.decode().catch(() => null))));
  await pxFrame();
  pxInlineImages(host);
  const extract = pxExtract(host, el, metrics);
  const rasters = await pxRasterize(host, css, extract.jobs);
  let bgKey = `bg-${light ? 'light' : 'dark'}`;
  if (!media.has(bgKey)) {
    const bg = await pxBackground(host, css);
    pxAddMedia(media, bgKey, { name: `${bgKey}.${bg.type}`, data: bg.data, type: bg.type, canvas: bg.canvas });
  }
  let nodes = extract.nodes;
  const flat = await pxFlatten(nodes, extract.jobs, rasters, media.get(bgKey), media);
  if (flat) {
    bgKey = `bg-slide-${index + 1}`;
    pxAddMedia(media, bgKey, { name: `bg-${index + 1}.jpeg`, data: flat.data, type: 'jpeg' });
    nodes = flat.nodes;
  }
  // The pictures that stay go into the package now, so later slides know which bytes it already holds.
  rasters.forEach((r, job) => {
    if (!r) return;
    delete r.canvas;
    if (!flat || !flat.merged.has(r)) pxAddMedia(media, `raster:${index + 1}:${job}`, { name: `image${media.size + 1}.${r.type}`, data: r.data, type: r.type });
  });
  const view = localized(slide);
  return { index, layout: slide.layout, light, hidden: isHiddenSlide(index), notes: String(view.notes || '').trim(), bg: bgKey, nodes, rasters };
}

/* Decoration that lies right on the stage – planets, orbits and glows a layout paints with pseudo-elements, soft glows
   without content, the opaque surface of a light slide – goes into this slide's background JPEG instead of a picture
   of its own. Only parts without animation or rotation, and only when nothing that stays a separate object lies under
   them: the slide looks the same, texts and shapes stay editable on top. The background keeps the parts' resolution
   (1× like the stage, 2× for small sharp parts). Only when the file gets smaller: pictures another slide already uses
   cost nothing, the same background twice is one media part. */
async function pxFlatten(nodes, jobs, rasters, base, media) {
  if (!base || base.type !== 'jpeg' || !base.canvas) return null;
  const candidate = node => {
    const r = node.type === 'raster' ? rasters[node.job] : null;
    const job = r ? jobs[node.job] : null;
    return Boolean(r && r.canvas && ((job.surface && r.type === 'jpeg') || job.decor) && !node.at && !node.tfs.length && !(node.name || '').startsWith('!!'));
  };
  // Stored with 2× pixels (small and sharp, see pxCrop): needs a 2× background. The surface of a light slide is a
  // gradient like the stage, which is 1× as well.
  const fine = r => !(r.type === 'jpeg' && r.w >= 1919) && r.canvas.width / r.w > 1.25;
  const cost = r => (pxKnownMedia(media, r.data, r.type) ? 0 : r.data.length);
  const candidates = nodes.filter(candidate).map(node => rasters[node.job]);
  if (!candidates.length) return null;
  let best = { size: candidates.reduce((sum, r) => sum + cost(r), 0) };
  // All candidates (2× background when a fine part is among them), or only those that fit a 1× background.
  const plans = candidates.some(fine) ? [() => true, r => !fine(r)] : [() => true];
  for (const take of plans) {
    const kept = [];
    const below = [];
    const merged = [];
    for (const node of nodes) {
      const box = pxPaintBox(node, rasters);
      const r = candidate(node) && take(rasters[node.job]) ? rasters[node.job] : null;
      if (r && box && !below.some(b => b.x < box.x + box.w && box.x < b.x + b.w && b.y < box.y + box.h && box.y < b.y + b.h)) merged.push(r);
      else {
        kept.push(node);
        if (box) below.push(box);
      }
    }
    if (!merged.length) continue;
    const k = merged.some(fine) ? 2 : 1;
    const canvas = document.createElement('canvas');
    canvas.width = 1920 * k;
    canvas.height = 1080 * k;
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(base.canvas, 0, 0, canvas.width, canvas.height);
    merged.forEach(r => ctx.drawImage(r.canvas, r.x * k, r.y * k, r.w * k, r.h * k));
    const data = await pxBytes(await pxBlob(canvas, 'image/jpeg', 0.88));
    const size = (pxKnownMedia(media, data, 'jpeg') ? 0 : data.length) + candidates.filter(r => !merged.includes(r)).reduce((sum, r) => sum + cost(r), 0);
    if (size < best.size) best = { size, nodes: kept, data, merged: new Set(merged) };
  }
  return best.data ? best : null;
}

/** Where a node paints on the slide, with room for shadows, glows and glyphs that reach past its box. */
function pxPaintBox(node, rasters) {
  if (node.type === 'group') {
    const boxes = node.children.map(child => pxPaintBox(child, rasters)).filter(Boolean);
    if (!boxes.length) return null;
    const x = Math.min(...boxes.map(b => b.x));
    const y = Math.min(...boxes.map(b => b.y));
    return { x, y, w: Math.max(...boxes.map(b => b.x + b.w)) - x, h: Math.max(...boxes.map(b => b.y + b.h)) - y };
  }
  let box;
  let pad = 2;
  if (node.type === 'text') {
    box = pxText(node, 1, '', 'de').box;
    pad = 4 + Math.max(...node.paras.map(p => p.size || 0)) * 0.5;
  } else if (node.type === 'raster') {
    const r = rasters[node.job];
    if (!r) return null;
    box = pxPlace(node, r.x, r.y, r.w, r.h);
  } else {
    box = pxPlace(node, node.x, node.y, node.w, node.h);
    const sh = node.shadow;
    if (sh) pad += Math.abs(sh.x) + Math.abs(sh.y) + sh.blur * 1.5 + Math.max(0, sh.spread);
    if (node.line) pad += node.line.w;
  }
  const a = ((box.rot || 0) * Math.PI) / 180;
  const w = Math.abs(box.w * Math.cos(a)) + Math.abs(box.h * Math.sin(a));
  const h = Math.abs(box.w * Math.sin(a)) + Math.abs(box.h * Math.cos(a));
  return { x: box.x + box.w / 2 - w / 2 - pad, y: box.y + box.h / 2 - h / 2 - pad, w: w + 2 * pad, h: h + 2 * pad };
}

/* Images that are not data URLs cannot load inside an SVG image: inline them while they are on screen. */
function pxInlineImages(host) {
  host.querySelectorAll('img').forEach(img => {
    const src = img.currentSrc || img.src;
    if (!src || src.startsWith('data:') || !img.naturalWidth) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      img.src = canvas.toDataURL('image/png');
    } catch {
      /* cross-origin image: stays as it is */
    }
  });
}

/* Decomposition ---------------------------------------------------------------------------------- */
function pxFontMetrics(metrics, family) {
  if (!metrics.has(family)) {
    const box = document.createElement('div');
    box.style.cssText = `position:fixed;left:-40000px;top:0;font-family:${family};font-size:100px;line-height:normal;white-space:nowrap`;
    box.innerHTML = 'Hxg<span style="display:inline-block;width:0;height:0;vertical-align:baseline"></span>';
    document.body.appendChild(box);
    const outer = box.getBoundingClientRect();
    const mark = box.querySelector('span').getBoundingClientRect();
    metrics.set(family, { ascent: (mark.bottom - outer.top) / 100, normal: outer.height / 100 });
    box.remove();
  }
  return metrics.get(family);
}

function pxExtract(host, slideEl, metrics) {
  const canvas = host.querySelector('.kn-canvas');
  const cr = canvas.getBoundingClientRect();
  const K = cr.width / 1920 || 1;
  const OX = cr.left;
  const OY = cr.top;
  let uid = 0;
  const jobs = [];
  const state = { titleDone: false };
  const P = v => Number.parseFloat(v) || 0;
  const rectOf = r => ({ x: (r.left - OX) / K, y: (r.top - OY) / K, w: r.width / K, h: r.height / K });
  const idOf = el => el.dataset.ppId || (el.dataset.ppId = `e${(uid += 1)}`);
  const NONTEXT = new Set(['img', 'svg', 'canvas', 'video', 'iframe', 'input', 'textarea', 'select', 'picture', 'object']);
  const SIDES = ['Top', 'Right', 'Bottom', 'Left'];

  function color(str) {
    if (!str || str === 'transparent' || str === 'none') return null;
    let m = str.match(/^rgba?\(([^)]+)\)/);
    if (m) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    }
    m = str.match(/^color\(srgb ([^)]+)\)/);
    if (m) {
      const p = m[1].split(/[\s/]+/).filter(Boolean).map(Number);
      return { r: Math.round(p[0] * 255), g: Math.round(p[1] * 255), b: Math.round(p[2] * 255), a: p.length > 3 ? p[3] : 1 };
    }
    return null;
  }
  const visible = c => c && c.a > 0.004;

  function splitTop(str) {
    const out = [];
    let depth = 0;
    let cur = '';
    for (const ch of str) {
      if (ch === '(') depth += 1;
      if (ch === ')') depth -= 1;
      if (ch === ',' && depth === 0) {
        out.push(cur.trim());
        cur = '';
      } else cur += ch;
    }
    if (cur.trim()) out.push(cur.trim());
    return out;
  }

  function linearGradient(layer, w, h) {
    const m = layer.match(/^linear-gradient\((.*)\)$/s);
    if (!m) return null;
    const args = splitTop(m[1]);
    let angle = 180;
    const first = args[0];
    if (/^-?[\d.]+(deg|turn|rad|grad)$/.test(first)) {
      const v = Number.parseFloat(first);
      angle = first.endsWith('turn') ? v * 360 : first.endsWith('rad') ? (v * 180) / Math.PI : first.endsWith('grad') ? v * 0.9 : v;
      args.shift();
    } else if (/^to /.test(first)) {
      const map = { 'to top': 0, 'to right': 90, 'to bottom': 180, 'to left': 270, 'to top right': 45, 'to right top': 45, 'to bottom right': 135, 'to right bottom': 135, 'to bottom left': 225, 'to left bottom': 225, 'to top left': 315, 'to left top': 315 };
      angle = map[first] ?? 180;
      args.shift();
    }
    const rad = (angle * Math.PI) / 180;
    const len = Math.abs(w * Math.sin(rad)) + Math.abs(h * Math.cos(rad)) || 1;
    const stops = [];
    for (const arg of args) {
      const cm = arg.match(/^(rgba?\([^)]*\)|color\([^)]*\)|transparent)\s*(.*)$/);
      if (!cm) return null;
      const c = cm[1] === 'transparent' ? { r: 0, g: 0, b: 0, a: 0 } : color(cm[1]);
      if (!c) return null;
      const positions = cm[2].trim() ? cm[2].trim().split(/\s+/) : [];
      const pos = positions.map(p => (p.endsWith('%') ? Number.parseFloat(p) / 100 : Number.parseFloat(p) / len));
      if (!pos.length) stops.push({ c, pos: null });
      pos.forEach(p => stops.push({ c, pos: p }));
    }
    if (stops.length < 2) return null;
    if (stops[0].pos === null) stops[0].pos = 0;
    if (stops[stops.length - 1].pos === null) stops[stops.length - 1].pos = 1;
    for (let i = 1; i < stops.length; i += 1) {
      if (stops[i].pos === null) {
        let j = i;
        while (stops[j].pos === null) j += 1;
        const a = stops[i - 1].pos;
        const b = stops[j].pos;
        for (let k = i; k < j; k += 1) stops[k].pos = a + ((b - a) * (k - i + 1)) / (j - i + 1);
      }
      if (stops[i].pos < stops[i - 1].pos) stops[i].pos = stops[i - 1].pos;
    }
    return { angle, stops };
  }

  function gradients(bg, w, h) {
    if (!bg || bg === 'none') return [];
    const out = [];
    for (const layer of splitTop(bg)) {
      const g = linearGradient(layer, w, h);
      if (!g) return null;
      out.push(g);
    }
    return out;
  }

  function shadows(str) {
    if (!str || str === 'none') return [];
    return splitTop(str).map(part => {
      const cm = part.match(/(rgba?\([^)]*\)|color\([^)]*\))/);
      const c = cm ? color(cm[1]) : { r: 0, g: 0, b: 0, a: 1 };
      const rest = part.replace(cm ? cm[1] : '', '').trim();
      const nums = rest.replace('inset', '').trim().split(/\s+/).filter(Boolean).map(Number.parseFloat);
      return { c, x: nums[0] || 0, y: nums[1] || 0, blur: nums[2] || 0, spread: nums[3] || 0, inset: /inset/.test(rest) };
    });
  }

  function tfInfo(s) {
    const parts = [];
    if (s.translate && s.translate !== 'none') {
      const t = s.translate.split(' ');
      if (t.length > 2) return { atomic: true };
      parts.push(`translate(${t[0]}, ${t[1] || '0px'})`);
    }
    if (s.rotate && s.rotate !== 'none') {
      if (s.rotate.split(' ').length > 1) return { atomic: true };
      parts.push(`rotate(${s.rotate})`);
    }
    if (s.scale && s.scale !== 'none') {
      const t = s.scale.split(' ');
      if (t.length > 2) return { atomic: true };
      parts.push(`scale(${t[0]}, ${t[1] || t[0]})`);
    }
    if (s.transform && s.transform !== 'none') parts.push(s.transform);
    if (!parts.length) return null;
    let m;
    try {
      m = new DOMMatrix(parts.join(' '));
    } catch {
      return { atomic: true };
    }
    if (!m.is2D) return { atomic: true };
    const sx = Math.hypot(m.a, m.b);
    const sy = Math.hypot(m.c, m.d);
    if (Math.abs(m.a * m.c + m.b * m.d) / (sx * sy || 1) > 0.01) return { atomic: true };
    return { angle: (Math.atan2(m.b, m.a) * 180) / Math.PI, sx, sy };
  }

  function scaleOf(el) {
    let k = 1;
    for (let e = el; e && e !== canvas && e.nodeType === 1; e = e.parentElement) {
      const t = tfInfo(getComputedStyle(e));
      if (t && !t.atomic) k *= (t.sx + t.sy) / 2;
    }
    return k;
  }

  function pseudoPaints(el, which) {
    const ps = getComputedStyle(el, which);
    if (!ps || ps.content === 'none' || ps.content === 'normal' || ps.display === 'none' || ps.visibility === 'hidden' || P(ps.opacity) === 0) return false;
    if (ps.width === '0px' || ps.height === '0px') return false;
    const box = visible(color(ps.backgroundColor)) || ps.backgroundImage !== 'none' || SIDES.some(sd => P(ps[`border${sd}Width`]) > 0 && visible(color(ps[`border${sd}Color`])) && ps[`border${sd}Style`] !== 'none') || ps.boxShadow !== 'none';
    const text = !/^["']{2}$/.test(ps.content) && ps.content !== 'none';
    return box || text;
  }

  const clipsText = s => /text/.test(s.webkitBackgroundClip || '') || /text/.test(s.backgroundClip || '');

  function hasPaint(el, s) {
    if (visible(color(s.backgroundColor))) return true;
    if (s.backgroundImage !== 'none' && !clipsText(s)) return true;
    if (SIDES.some(sd => P(s[`border${sd}Width`]) > 0 && visible(color(s[`border${sd}Color`])) && s[`border${sd}Style`] !== 'none')) return true;
    if (s.boxShadow !== 'none') return true;
    return pseudoPaints(el, '::before') || pseudoPaints(el, '::after');
  }

  function atOf(el) {
    const owner = el.closest('[data-at]');
    if (!owner || !slideEl.contains(owner)) return null;
    const raw = getComputedStyle(owner).getPropertyValue('--d').trim();
    const delay = /ms$/.test(raw) ? P(raw) : /s$/.test(raw) ? P(raw) * 1000 : P(raw);
    return { at: Number(owner.dataset.at), fx: owner.dataset.fx || 'up', until: owner.dataset.until !== undefined ? Number(owner.dataset.until) : null, delay };
  }
  const atKey = a => (a ? `${a.at}|${a.fx}|${a.until}` : '-');

  function intersect(a, b) {
    const x = Math.max(a.x, b.x);
    const y = Math.max(a.y, b.y);
    const r = Math.min(a.x + a.w, b.x + b.w);
    const btm = Math.min(a.y + a.h, b.y + b.h);
    return r - x > 0.5 && btm - y > 0.5 ? { x, y, w: r - x, h: btm - y } : null;
  }
  const inside = (a, b) => a.x >= b.x - 1 && a.y >= b.y - 1 && a.x + a.w <= b.x + b.w + 1 && a.y + a.h <= b.y + b.h + 1;
  const near = (a, b, t = 2) => Math.abs(a.x - b.x) < t && Math.abs(a.y - b.y) < t && Math.abs(a.w - b.w) < t && Math.abs(a.h - b.h) < t;

  function radii(s, r, k) {
    const raws = ['TopLeft', 'TopRight', 'BottomRight', 'BottomLeft'].map(corner => s[`border${corner}Radius`].split(' '));
    const out = raws.map(([raw]) => (raw.endsWith('%') ? (Number.parseFloat(raw) / 100) * Math.min(r.w, r.h) : P(raw) * k));
    // border-radius: 50% on a non-square box is an ellipse in CSS, not a pill.
    out.ellipse = raws.every(parts => parts.every(p => p.endsWith('%') && Number.parseFloat(p) >= 50));
    return out;
  }

  function geometry(rad, r) {
    const ss = Math.min(r.w, r.h);
    if (rad.ellipse) return { prst: 'ellipse' };
    const [tl, tr, br, bl] = rad.map(v => Math.max(0, Math.min(v, ss / 2)));
    if (Math.max(tl, tr, br, bl) < 0.5) return { prst: 'rect' };
    const eq = (a, b) => Math.abs(a - b) < 0.6;
    if (eq(tl, tr) && eq(tr, br) && eq(br, bl)) {
      if (tl >= ss / 2 - 0.5 && Math.abs(r.w - r.h) < 1.5) return { prst: 'ellipse' };
      return { prst: 'roundRect', adj: Math.min(50000, Math.round((tl / ss) * 100000)) };
    }
    if (eq(tl, tr) && eq(br, bl) && br < 0.5) return { prst: 'round2SameRect', adj: Math.round((tl / ss) * 100000), adj2: 0 };
    return { prst: 'cust', rad: [tl, tr, br, bl], w: r.w, h: r.h };
  }

  // Corners a rounded overflow ancestor cuts off this box (a header bar in a rounded card, a cover image).
  function clipCut(r, c, rad) {
    const out = [...rad];
    out.ellipse = rad.ellipse;
    for (let i = 0; i < c.clips.length; i++) {
      const cl = c.clips[i];
      const cr = c.clipRadii[i];
      if (cr.ellipse && !(Math.abs(cl.w - cl.h) < 1.5)) return null;
      const corners = [
        [r.x - cl.x, r.y - cl.y],
        [cl.x + cl.w - r.x - r.w, r.y - cl.y],
        [cl.x + cl.w - r.x - r.w, cl.y + cl.h - r.y - r.h],
        [r.x - cl.x, cl.y + cl.h - r.y - r.h],
      ];
      for (let k = 0; k < 4; k++) {
        const R = Math.min(cr[k], Math.min(cl.w, cl.h) / 2);
        const [dx, dy] = corners[k].map(v => Math.max(0, v));
        if (R < 0.5 || dx >= R || dy >= R) continue;
        const depth = Math.hypot(R - dx, R - dy) - R;
        if (depth < 0.75) continue;
        if (Math.abs(dx - dy) > 2) return null;
        out[k] = Math.max(out[k], R - (dx + dy) / 2);
      }
    }
    return out;
  }

  const base = c => ({ at: c.at, tfs: [] });

  // soft: blur radius in slide pixels when the whole picture is blurred; decor: paint without content, surface: paint
  // across the whole slide (both may go into the background, see pxFlatten).
  function rasterJob(el, c, deep, rect, margin = 0, { soft = 0, decor = false, surface = false } = {}) {
    const box = { x: rect.x - margin, y: rect.y - margin, w: rect.w + 2 * margin, h: rect.h + 2 * margin };
    const clip = intersect(box, { x: 0, y: 0, w: 1920, h: 1080 });
    if (!clip) return null;
    // An overflow clip inside the picture would cut the blur with a sharp edge.
    const blur = soft && c.clips.every(cl => inside(clip, cl)) ? soft : 0;
    jobs.push({ id: idOf(el), deep, rect: clip, untf: [...c.untf], exact: margin === 0, soft: blur, decor, surface });
    return { type: 'raster', job: jobs.length - 1, x: clip.x, y: clip.y, w: clip.w, h: clip.h, name: c.name, ...base(c) };
  }

  // Blur radius (slide pixels) of a filter that only blurs and shifts colours; 0 when it can draw sharp edges.
  function softBlur(el, s) {
    if (!/^(\s*(blur|opacity|brightness|saturate|grayscale|sepia|hue-rotate|invert)\([^()]*\))+\s*$/.test(s.filter)) return 0;
    if ((s.clipPath && s.clipPath !== 'none') || (s.webkitMaskImage && s.webkitMaskImage !== 'none')) return 0;
    const radius = Math.sqrt([...s.filter.matchAll(/blur\(([\d.]+)px\)/g)].reduce((sum, m) => sum + Number(m[1]) ** 2, 0));
    return radius * scaleOf(el);
  }

  function deepBounds(el) {
    let u = rectOf(el.getBoundingClientRect());
    for (const d of el.querySelectorAll('*')) {
      const r = d.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      const q = rectOf(r);
      const x = Math.min(u.x, q.x);
      const y = Math.min(u.y, q.y);
      u = { x, y, w: Math.max(u.x + u.w, q.x + q.w) - x, h: Math.max(u.y + u.h, q.y + q.h) - y };
    }
    return u;
  }

  // Own paint of a box: native shapes, or a picture of exactly this box when PowerPoint cannot draw it.
  function ownPaint(el, s, c, r) {
    if (r.w < 0.5 || r.h < 0.5) return [];
    const k = scaleOf(el);
    const pseudo = pseudoPaints(el, '::before') || pseudoPaints(el, '::after');
    const bgc = color(s.backgroundColor);
    const grads = clipsText(s) ? [] : gradients(s.backgroundImage, r.w, r.h);
    const borders = SIDES.map(sd => ({ w: P(s[`border${sd}Width`]) * k, c: color(s[`border${sd}Color`]), style: s[`border${sd}Style`] })).map(b => (b.w > 0 && visible(b.c) && b.style !== 'none' && b.style !== 'hidden' ? b : null));
    const shs = shadows(s.boxShadow);
    const hasFill = visible(bgc) || (grads && grads.length);
    const ow = s.outlineStyle !== 'none' && s.outlineStyle !== 'hidden' ? P(s.outlineWidth) * k : 0;
    const outline = ow > 0 && visible(color(s.outlineColor)) ? { w: ow, c: color(s.outlineColor), off: P(s.outlineOffset) * k, dash: s.outlineStyle } : null;
    if (!hasFill && !borders.some(Boolean) && !shs.length && !pseudo && !outline && grads !== null) return [];
    const cut = clipCut(r, c, radii(s, r, k));
    const rad = cut || radii(s, r, k);
    const geo = geometry(rad, r);
    const clipped = !cut || c.clips.some(cl => !inside(r, cl));
    let native = !pseudo && grads !== null && !clipped;
    const anyBorder = borders.some(Boolean);
    const uniform = anyBorder && borders.every(b => b && Math.abs(b.w - borders[0].w) < 0.3 && b.c.r === borders[0].c.r && b.c.g === borders[0].c.g && b.c.b === borders[0].c.b && Math.abs(b.c.a - borders[0].c.a) < 0.01);
    if (anyBorder && !uniform && geo && geo.prst !== 'rect') native = false;
    const outer = shs.filter(x => !x.inset);
    // PowerPoint derives inner shadows from the shape's transparency: on see-through fills they tint the whole shape.
    const opaqueFill = (visible(bgc) && bgc.a >= 0.99) || (grads || []).some(g => g.stops.every(st => st.c.a >= 0.99));
    const insetSh = shs.find(x => x.inset && x.c && x.c.a > 0);
    if (insetSh && !opaqueFill && (insetSh.blur > 4 || Math.abs(insetSh.spread) > 2)) native = false;
    if (!native) {
      let margin = 2;
      outer.forEach(x => {
        margin = Math.max(margin, Math.abs(x.x) + Math.abs(x.y) + x.blur * 1.5 + Math.max(0, x.spread));
      });
      if (pseudo) margin = Math.max(margin, 80);
      if (outline) margin = Math.max(margin, outline.off + outline.w + 2);
      // Only the pseudo-elements paint (a layout's planet, orbit or glow): decoration, not an object of the slide.
      const decor = pseudo && !visible(bgc) && s.backgroundImage === 'none' && !anyBorder && !shs.length && !outline;
      // A box that covers the whole slide (the surface of a light slide) is its background once it is opaque.
      const surface = !pseudo && r.x <= 1 && r.y <= 1 && r.x + r.w >= 1919 && r.y + r.h >= 1079;
      const j = rasterJob(el, c, false, r, margin, { decor, surface });
      return j ? [j] : [];
    }
    const out = [];
    let line = null;
    let ring = null;
    const realShadow = outer.find(x => !(x.blur === 0 && x.x === 0 && x.y === 0 && x.spread > 0));
    const ringShadow = outer.find(x => x.blur === 0 && x.x === 0 && x.y === 0 && x.spread > 0);
    if (ringShadow && !anyBorder) ring = { w: ringShadow.spread * k, c: ringShadow.c };
    if (uniform) line = { w: borders[0].w, c: borders[0].c, dash: borders[0].style };
    const shadow = realShadow ? { x: realShadow.x * k, y: realShadow.y * k, blur: realShadow.blur * k, spread: realShadow.spread * k, c: realShadow.c } : null;
    const inner = insetSh && opaqueFill ? { x: insetSh.x * k, y: insetSh.y * k, blur: insetSh.blur * k, c: insetSh.c } : null;
    const fills = [];
    if (visible(bgc)) fills.push({ type: 'solid', c: bgc });
    if (grads) [...grads].reverse().forEach(g => fills.push({ type: 'grad', ...g }));
    if (!fills.length) fills.push(null);
    fills.forEach((fill, i) => {
      const last = i === fills.length - 1;
      let box = r;
      let ln = null;
      if (last && line) {
        box = { x: r.x + line.w / 2, y: r.y + line.w / 2, w: r.w - line.w, h: r.h - line.w };
        ln = line;
      }
      if (last && ring) {
        box = { x: r.x - ring.w / 2, y: r.y - ring.w / 2, w: r.w + ring.w, h: r.h + ring.w };
        ln = { w: ring.w, c: ring.c, dash: 'solid' };
      }
      const g = geometry(Object.assign(rad.map(v => v - (ln && line ? line.w / 2 : 0)), { ellipse: rad.ellipse }), box);
      if (!fill && !ln && !(i === 0 && shadow)) return;
      out.push({ type: 'shape', ...box, geo: g, fill, line: ln, shadow: i === 0 ? shadow : null, inner: last && fill ? inner : null, alpha: c.opacity, name: c.name, ...base(c) });
    });
    if (anyBorder && !uniform) {
      borders.forEach((b, i) => {
        if (!b) return;
        const sd = SIDES[i];
        const box = sd === 'Top' ? { x: r.x, y: r.y, w: r.w, h: b.w } : sd === 'Bottom' ? { x: r.x, y: r.y + r.h - b.w, w: r.w, h: b.w } : sd === 'Left' ? { x: r.x, y: r.y, w: b.w, h: r.h } : { x: r.x + r.w - b.w, y: r.y, w: b.w, h: r.h };
        out.push({ type: 'shape', ...box, geo: { prst: 'rect' }, fill: { type: 'solid', c: b.c }, line: null, shadow: null, alpha: c.opacity, name: c.name, ...base(c) });
      });
    }
    if (outline) {
      const d = outline.off + outline.w / 2;
      const box = { x: r.x - d, y: r.y - d, w: r.w + 2 * d, h: r.h + 2 * d };
      const og = geometry(Object.assign(rad.map(v => (v > 0 ? v + d : 0)), { ellipse: rad.ellipse }), box);
      out.push({ type: 'shape', ...box, geo: og, fill: null, line: { w: outline.w, c: outline.c, dash: outline.dash }, shadow: null, alpha: c.opacity, name: c.name, ...base(c) });
    }
    return out;
  }

  // Text: an element whose whole content can be one PowerPoint text box.
  function pureText(el, s) {
    if (!el.textContent.trim()) return false;
    const HEAD = 'h1, h2, h3, h4, h5, h6, .kn-title, .kn-eyebrow';
    if (!el.matches(HEAD) && Array.from(el.querySelectorAll(HEAD)).some(h => h.textContent.trim() !== el.textContent.trim())) return false;
    const rowOk = (e, es) => {
      if (!/flex|grid/.test(es.display)) return true;
      const kids = Array.from(e.childNodes).filter(n => (n.nodeType === 3 && n.textContent.trim()) || (n.nodeType === 1 && getComputedStyle(n).display !== 'none'));
      if (kids.length < 2) return true;
      if (/flex/.test(es.display)) return es.flexDirection.startsWith('column');
      return es.gridTemplateColumns.trim().split(/\s+/).length < 2;
    };
    if (!rowOk(el, s)) return false;
    const keys = new Set();
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const t = walker.currentNode;
      if (!t.textContent.trim()) continue;
      keys.add(atKey(atOf(t.parentElement)));
    }
    if (keys.size > 1) return false;
    for (const d of el.querySelectorAll('*')) {
      const ds = getComputedStyle(d);
      if (ds.display === 'none') continue;
      if (NONTEXT.has(d.localName)) return false;
      if (ds.position === 'absolute' || ds.position === 'fixed' || ds.float !== 'none') return false;
      if (hasPaint(d, ds)) return false;
      // Inline boxes wider than their text (fixed widths, margins, padding) need their own text box to keep the gap.
      if (ds.display.startsWith('inline') && Math.abs((P(ds.marginLeft) || 0) + (P(ds.marginRight) || 0) + (P(ds.paddingLeft) || 0) + (P(ds.paddingRight) || 0)) > 1) return false;
      if (/^inline-(block|flex|grid)$/.test(ds.display)) {
        gapRange.selectNodeContents(d);
        if (d.getBoundingClientRect().width - gapRange.getBoundingClientRect().width > 2) return false;
      }
      const t = tfInfo(ds);
      if (t && (t.atomic || Math.abs(t.angle) > 0.25 || Math.abs(t.sx - 1) > 0.02 || Math.abs(t.sy - 1) > 0.02)) return false;
      if (!rowOk(d, ds)) return false;
      if (P(ds.opacity) < 0.99 && d.textContent.trim()) return false;
      // Inner multi-column text with rules: handled on its own so the rules can be drawn.
      if (Number.parseInt(ds.columnCount, 10) > 1 && P(ds.columnRuleWidth) > 0 && ds.columnRuleStyle !== 'none') return false;
    }
    return true;
  }

  const gapRange = document.createRange();
  let measureSpan = null;
  const textW = (str, cs, k = 1, tnum = false) => {
    if (!measureSpan) {
      measureSpan = document.createElement('span');
      measureSpan.style.cssText = 'position:fixed;left:-40000px;top:0;white-space:pre';
      document.body.appendChild(measureSpan);
    }
    measureSpan.style.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    measureSpan.style.letterSpacing = cs.letterSpacing;
    measureSpan.style.fontVariantNumeric = tnum ? 'tabular-nums' : 'normal';
    measureSpan.textContent = str;
    return measureSpan.getBoundingClientRect().width * k;
  };

  function textShadow(cs, k) {
    const sh = shadows(cs.textShadow).find(x => x.c && x.c.a > 0);
    return sh ? { x: sh.x * k, y: sh.y * k, blur: sh.blur * k, c: sh.c } : null;
  }

  const ROMAN = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  const roman = n => ROMAN.reduce((acc, [v, s]) => {
    while (n >= v) {
      acc += s;
      n -= v;
    }
    return acc;
  }, '');
  const alphaNum = n => {
    let s = '';
    for (let m = n; m > 0; m = Math.floor((m - 1) / 26)) s = String.fromCharCode(97 + ((m - 1) % 26)) + s;
    return s;
  };

  // The ::marker of an outside list item: a PowerPoint bullet (or numbering) hanging left of the text.
  function markerOf(li, cs) {
    if (cs.listStylePosition !== 'outside' || cs.listStyleImage !== 'none') return null;
    const ms = getComputedStyle(li, '::marker');
    const type = cs.listStyleType;
    const k = scaleOf(li);
    const col = color(ms.color) || color(cs.color);
    let ch = null;
    let symbol = false;
    if (ms.content && ms.content !== 'normal') {
      const m = ms.content.match(/^"(.*)"$/);
      if (!m || !m[1].trim()) return null;
      ch = m[1];
    } else if (!type || type === 'none') return null;
    else if (/^["']/.test(type)) ch = type.slice(1, -1);
    else {
      ch = { disc: '•', circle: '◦', square: '▪' }[type] || null;
      symbol = ch !== null;
    }
    // Chrome hangs symbol bullets by the glyph plus a fixed 7px marker padding; text markers by their own width.
    if (ch !== null) return { char: ch.trim(), font: /[◦▪]/.test(ch) ? 'Arial' : null, c: col, w: symbol ? textW(`${ch} `, ms, k) + 7 * k : textW(ch, ms, k), label: ch.trim(), mfont: fontOf(ms), msize: P(ms.fontSize) * k };
    let n = li.parentElement && li.parentElement.localName === 'ol' ? li.parentElement.start || 1 : 1;
    for (let sib = li.parentElement ? li.parentElement.firstElementChild : null; sib && sib !== li; sib = sib.nextElementSibling) {
      if (getComputedStyle(sib).display !== 'list-item') continue;
      n = sib.hasAttribute('value') ? Number.parseInt(sib.getAttribute('value'), 10) + 1 : n + 1;
    }
    if (li.hasAttribute('value')) n = Number.parseInt(li.getAttribute('value'), 10) || n;
    const auto = { 'lower-alpha': 'alphaLcPeriod', 'lower-latin': 'alphaLcPeriod', 'upper-alpha': 'alphaUcPeriod', 'upper-latin': 'alphaUcPeriod', 'lower-roman': 'romanLcPeriod', 'upper-roman': 'romanUcPeriod' }[type] || 'arabicPeriod';
    const label = `${{ alphaLcPeriod: alphaNum(n), alphaUcPeriod: alphaNum(n).toUpperCase(), romanLcPeriod: roman(n), romanUcPeriod: roman(n).toUpperCase() }[auto] || n}.`;
    return { auto, start: n, c: col, w: textW(`${label} `, ms, k, true), label, mfont: fontOf(ms), msize: P(ms.fontSize) * k };
  }

  // A list item that is not one text box gets its marker as a small text box of its own.
  function markerNode(li, s, c) {
    const m = markerOf(li, s);
    if (!m) return [];
    const walker = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    let t = walker.nextNode();
    while (t && !t.textContent.trim()) t = walker.nextNode();
    if (!t) return [];
    const i0 = t.textContent.search(/\S/);
    gapRange.setStart(t, i0);
    gapRange.setEnd(t, i0 + 1);
    const rr0 = gapRange.getClientRects()[0];
    if (!rr0) return [];
    const rr = rectOf(rr0);
    const k = scaleOf(li);
    const ts = getComputedStyle(t.parentElement);
    const tf = fontOf(ts);
    const baseline = rr.y + tf.metric.ascent * P(ts.fontSize) * scaleOf(t.parentElement);
    const left = rectOf(li.getBoundingClientRect()).x + (P(s.paddingLeft) + P(s.borderLeftWidth)) * k;
    const font = m.font ? { font: m.font, bold: false, metric: pxFontMetrics(metrics, m.font) } : m.mfont;
    const size = m.msize;
    const run = { text: m.label, ...font, size, italic: false, caps: false, spacing: 0, underline: false, tnum: false, fill: { type: 'solid', c: m.c || { r: 255, g: 255, b: 255, a: 1 }, alpha: c.opacity }, stroke: null, shadow: null };
    return [{ type: 'text', x: left - m.w, w: m.w * 1.2 + 6, wrap: false, paras: [{ runs: [run], L: size * font.metric.normal, lines: 1, baseline, align: 'l', metric: font.metric, size, marL: 0, marR: 0, indent: 0 }], role: null, name: c.name, at: atOf(li), tfs: [] }];
  }

  function fontOf(cs) {
    const family = cs.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
    const weight = Number.parseInt(cs.fontWeight, 10) || 400;
    const metric = pxFontMetrics(metrics, cs.fontFamily);
    return pxFontFor(family, weight, metric);
  }

  function textFill(p, el, cs, alpha) {
    for (let e = p; e && (e === el || el.contains(e)); e = e.parentElement) {
      const es = getComputedStyle(e);
      if (clipsText(es) && es.backgroundImage !== 'none') {
        const r = rectOf(e.getBoundingClientRect());
        const g = gradients(es.backgroundImage, r.w, r.h);
        if (g && g.length) return { type: 'grad', ...g[0], alpha };
      }
      if (e === el) break;
    }
    const col = color(cs.webkitTextFillColor) || color(cs.color) || { r: 255, g: 255, b: 255, a: 1 };
    return { type: 'solid', c: col, alpha };
  }

  function textNode(el, c, onlyNode) {
    const paras = [];
    let cur = null;
    const opacityBetween = e => {
      let o = 1;
      for (let x = e; x && x !== el; x = x.parentElement) o *= P(getComputedStyle(x).opacity) || 1;
      return o;
    };
    const newPara = block => {
      cur = { block, runs: [], nodes: [] };
      paras.push(cur);
    };
    const addText = (t, block) => {
      const p = t.parentElement;
      const cs = getComputedStyle(p);
      let text = t.textContent;
      if (!/pre/.test(cs.whiteSpace)) text = text.replace(/[ \t\n\r\f]+/g, ' ');
      if (!text) return;
      if (cs.textTransform === 'lowercase') text = text.toLowerCase();
      if (cs.textTransform === 'capitalize') text = text.replace(/\b\p{L}/gu, ch => ch.toUpperCase());
      if (!cur || cur.block !== block) newPara(block);
      const k = scaleOf(p);
      cur.runs.push({
        text,
        ...fontOf(cs),
        size: P(cs.fontSize) * k,
        italic: cs.fontStyle === 'italic',
        caps: cs.textTransform === 'uppercase',
        spacing: cs.letterSpacing === 'normal' ? 0 : P(cs.letterSpacing) * k,
        underline: /underline/.test(cs.textDecorationLine),
        tnum: /tabular-nums/.test(cs.fontVariantNumeric) || /tnum/.test(cs.fontFeatureSettings),
        fill: textFill(p, el, cs, c.opacity * opacityBetween(p)),
        stroke: P(cs.webkitTextStrokeWidth) > 0 ? { w: P(cs.webkitTextStrokeWidth) * k, c: color(cs.webkitTextStrokeColor) } : null,
        shadow: textShadow(cs, k),
      });
      cur.nodes.push(t);
    };
    const walk = (node, block) => {
      for (const ch of node.childNodes) {
        if (onlyNode && ch !== onlyNode && node === el) continue;
        if (ch.nodeType === 3) addText(ch, block);
        else if (ch.nodeType === 1) {
          const cs = getComputedStyle(ch);
          if (cs.display === 'none') continue;
          if (ch.localName === 'br') {
            if (!cur || cur.block !== block) newPara(block);
            cur.runs.push({ br: true });
            cur.nodes.push({ br: true });
          } else if (!cs.display.startsWith('inline')) {
            newPara(ch);
            if (cs.display === 'list-item') cur.bullet = markerOf(ch, cs);
            walk(ch, ch);
            cur = null;
          } else walk(ch, block);
        }
      }
    };
    walk(el, el);
    if (!onlyNode && getComputedStyle(el).display === 'list-item') {
      const own = paras.find(p => p.block === el);
      if (own && own === paras[0]) own.bullet = markerOf(el, getComputedStyle(el));
    }
    const firstNode = paras.flatMap(p => p.nodes).find(t => !t.br && t.textContent.trim());
    if (!firstNode) return [];
    const at = atOf(firstNode.parentElement);
    const ink = ch => !/\s/.test(ch);
    const out = [];
    const caps = [];
    const range = document.createRange();
    let clipBox = { x: -1e6, y: -1e6, w: 2e6, h: 2e6 };
    for (const cl of c.clips) clipBox = clipBox && intersect(clipBox, cl);
    if (!clipBox) return [];
    let col = 0;
    let lastTop = -Infinity;

    // Splits runs into consecutive groups holding the given numbers of visible characters.
    const splitRuns = (runs, counts) => {
      const groups = counts.map(() => []);
      let g = 0;
      let seen = 0;
      for (const r of runs) {
        if (r.br) {
          groups[g].push(r);
          continue;
        }
        let piece = '';
        for (const ch of r.text) {
          if (ink(ch) && seen === counts[g] && g < counts.length - 1) {
            if (piece.trim()) groups[g].push({ ...r, text: piece });
            g += 1;
            seen = 0;
            piece = '';
          }
          if (!piece && !ink(ch) && seen === 0) continue;
          piece += ch;
          if (ink(ch)) seen += 1;
        }
        if (piece.trim()) groups[g].push({ ...r, text: piece });
      }
      return groups.map(list => {
        while (list.length && list[0].br) list.shift();
        while (list.length && list[list.length - 1].br) list.pop();
        const last = list[list.length - 1];
        if (last) last.text = last.text.replace(/\s+$/, '');
        return list;
      });
    };

    // One paragraph (or the part of it in one column) as a PowerPoint paragraph: box width, breaks, baseline.
    const layout = (runs, lines, bs, big, L, spaceW) => {
      const align = { center: 'ctr', right: 'r', end: 'r', justify: 'just' }[bs.textAlign] || 'l';
      const baseline = lines[0].top + big.metric.ascent * big.size;
      const left = align === 'l' || align === 'just';
      const paraLeft = lines.length > 1 ? Math.min(...lines.slice(1).map(l => l.x)) : lines[0].x;
      const lo = Math.max(...lines.map(l => (left ? l.r - paraLeft : l.r - l.x)));
      let hi = Infinity;
      const natural = i => lines[i].chars[0].seg === lines[i - 1].chars[lines[i - 1].chars.length - 1].seg;
      for (let i = 1; i < lines.length; i += 1) {
        if (!natural(i)) continue;
        const a0 = lines[i - 1];
        const a1 = lines[i];
        hi = Math.min(hi, (left ? a0.r - paraLeft : a0.r - a0.x) + spaceW + (a1.wordR - a1.x));
      }
      let W;
      if (hi !== Infinity && hi - lo < Math.max(10, lo * 0.03)) {
        // Balanced or pretty wrapping cannot be reproduced by greedy wrapping: pin the browser's line breaks.
        const counts = [];
        let count = 0;
        lines.forEach((l, i) => {
          if (i > 0 && natural(i)) {
            counts.push(count);
            count = 0;
          }
          count += l.chars.filter(ch => ink(ch.ch)).length;
        });
        counts.push(count);
        const parts = splitRuns(runs, counts);
        runs = parts.flatMap((part, i) => (i ? [{ br: true, size: big.size }, ...part] : part));
        W = lo * 1.04 + 8;
      } else if (hi === Infinity) W = lo * 1.03 + 6;
      else W = Math.max(lo + 1, Math.min(hi - 1, (lo + hi) / 2));
      let bx;
      if (left) bx = paraLeft;
      else if (align === 'ctr') {
        const widest = lines.reduce((acc, l) => (l.r - l.x > acc.r - acc.x ? l : acc));
        bx = (widest.x + widest.r) / 2 - W / 2;
      } else bx = Math.max(...lines.map(l => l.r)) - W;
      return { runs, L, lines: lines.length, baseline, align, metric: big.metric, size: big.size, bx, bw: W, indent: left ? lines[0].x - paraLeft : 0 };
    };

    for (const p of paras) {
      let prevSpace = true;
      for (const r of p.runs) {
        if (r.br) {
          prevSpace = true;
          continue;
        }
        if (prevSpace) r.text = r.text.replace(/^ +/, '');
        if (r.text) prevSpace = r.text.endsWith(' ');
      }
      for (let i = p.runs.length - 1; i >= 0; i -= 1) {
        if (p.runs[i].br) continue;
        p.runs[i].text = p.runs[i].text.replace(/ +$/, '');
        if (p.runs[i].text) break;
      }
      p.runs = p.runs.filter(r => r.br || r.text);
      while (p.runs.length && p.runs[p.runs.length - 1].br) p.runs.pop();
      while (p.runs.length && p.runs[0].br) p.runs.shift();
      if (!p.runs.length) continue;
      // Character boxes → visual lines; forced breaks (<br>) are kept apart from natural wraps.
      const chars = [];
      let seg = 0;
      for (const t of p.nodes) {
        if (t.br) {
          seg += 1;
          continue;
        }
        const txt = t.textContent;
        for (let i = 0; i < txt.length; i += 1) {
          range.setStart(t, i);
          range.setEnd(t, i + 1);
          const rs = range.getClientRects();
          if (!rs.length) continue;
          const rr = rectOf(rs[0]);
          if (rr.h <= 0) continue;
          chars.push({ ch: txt[i], x: rr.x, r: rr.x + rr.w, y: rr.y, mid: rr.y + rr.h / 2, seg });
        }
      }
      if (!chars.length) continue;
      const bs = getComputedStyle(p.block);
      const big = p.runs.filter(r => !r.br).reduce((acc, r) => (r.size > acc.size ? r : acc), { size: 0 });
      let L = bs.lineHeight === 'normal' ? 0 : P(bs.lineHeight) * scaleOf(p.block);
      if (!L) L = big.size * big.metric.normal;
      // Text cut off by overflow (ellipsis, line clamp, fixed boxes) ends where the visible part ends.
      let ellW = 0;
      const shown = ch => {
        const cx = (ch.x + ch.r) / 2;
        return cx >= clipBox.x - 0.5 && cx <= clipBox.x + clipBox.w + 0.5 && ch.mid >= clipBox.y - 0.5 && ch.mid <= clipBox.y + clipBox.h + 0.5;
      };
      const hiddenAt = chars.findIndex(ch => ink(ch.ch) && !shown(ch));
      if (hiddenAt >= 0) {
        chars.length = hiddenAt;
        const ellipsis = [p.block, el].some(e => {
          const es = getComputedStyle(e);
          return es.textOverflow === 'ellipsis' || (es.webkitLineClamp && es.webkitLineClamp !== 'none');
        });
        if (ellipsis && chars.length) {
          ellW = textW('…', bs, scaleOf(p.block));
          const lastMid = chars[chars.length - 1].mid;
          const right = clipBox.x + clipBox.w - ellW + 0.5;
          while (chars.length && Math.abs(chars[chars.length - 1].mid - lastMid) < 2 && (chars[chars.length - 1].r > right || !ink(chars[chars.length - 1].ch))) chars.pop();
        }
        const keep = chars.filter(ch => ink(ch.ch)).length;
        if (!keep) continue;
        p.runs = splitRuns(p.runs, [keep, 1e9])[0];
        if (ellW) {
          const last = [...p.runs].reverse().find(r => !r.br);
          last.text = `${last.text.replace(/\s+$/, '')}…`;
        }
      }
      // A floated ::first-letter (drop cap) becomes its own text box; the lines next to it form their own paragraph.
      let capRight = null;
      const fl = p.block instanceof Element ? getComputedStyle(p.block, '::first-letter') : null;
      if (fl && fl.float && fl.float !== 'none' && p.nodes[0] && !p.nodes[0].br && p.block.contains(p.nodes[0])) {
        const ci = chars.findIndex(ch => ink(ch.ch));
        const first = p.runs.find(r => !r.br && /\S/.test(r.text));
        if (ci >= 0 && first) {
          const cap = chars.splice(ci, 1)[0];
          first.text = first.text.replace(/^(\s*)\S/u, '').replace(/^\s+/, '');
          p.runs = p.runs.filter(r => r.br || r.text);
          const k = scaleOf(p.block);
          const font = fontOf(fl);
          const size = P(fl.fontSize) * k;
          let fill = null;
          if (clipsText(fl) && fl.backgroundImage !== 'none') {
            const g = gradients(fl.backgroundImage, cap.r - cap.x, size);
            if (g && g.length) fill = { type: 'grad', ...g[0], alpha: c.opacity };
          }
          if (!fill) {
            const own = color(fl.webkitTextFillColor);
            fill = { type: 'solid', c: own && own.a > 0 ? own : color(fl.color) || { r: 255, g: 255, b: 255, a: 1 }, alpha: c.opacity };
          }
          const run = { text: cap.ch, ...font, size, italic: fl.fontStyle === 'italic', caps: false, spacing: 0, underline: false, tnum: false, fill, stroke: null };
          caps.push({ type: 'text', x: cap.x, w: (cap.r - cap.x) * 1.15 + 8, wrap: false, paras: [{ runs: [run], L: size * font.metric.normal, lines: 1, baseline: cap.y + font.metric.ascent * size, align: 'l', metric: font.metric, size, marL: 0, marR: 0, indent: 0 }], role: null, name: c.name, at, tfs: [] });
          capRight = cap.r;
        }
      }
      if (!chars.length || !p.runs.length) continue;
      const lines = [];
      for (const ch of chars) {
        const line = lines[lines.length - 1];
        if (line && Math.abs(line.mid - ch.mid) < L * 0.45) line.chars.push(ch);
        else lines.push({ mid: ch.mid, chars: [ch] });
      }
      for (const l of lines) {
        const inked = l.chars.filter(ch => ink(ch.ch));
        const from = inked.length ? l.chars.indexOf(inked[0]) : 0;
        l.x = inked.length ? Math.min(...inked.map(ch => ch.x)) : l.chars[0].x;
        l.r = inked.length ? Math.max(...inked.map(ch => ch.r)) : l.chars[l.chars.length - 1].r;
        l.top = Math.min(...l.chars.map(ch => ch.y));
        let wordR = l.x;
        for (const ch of l.chars.slice(from)) {
          if (!ink(ch.ch)) break;
          wordR = Math.max(wordR, ch.r);
        }
        l.wordR = wordR;
      }
      const space = chars.find(ch => ch.ch === ' ' && ch.r - ch.x > 0.5);
      if (ellW) lines[lines.length - 1].r += ellW;
      const spaceW = space ? space.r - space.x : big.size * 0.26;
      // CSS columns: a line higher up than the previous one starts the next column (its own text box).
      const groups = [];
      lines.forEach((l, i) => {
        const prev = lines[i - 1];
        const up = prev ? l.top < prev.top - L * 0.5 : l.top < lastTop - L * 0.5;
        if (up) col += 1;
        const beside = capRight !== null && l.x > capRight - 2;
        const prevBeside = prev && capRight !== null && prev.x > capRight - 2;
        if (!prev || up || (prevBeside && !beside)) groups.push({ col, lines: [l] });
        else groups[groups.length - 1].lines.push(l);
      });
      lastTop = lines[lines.length - 1].top;
      const counts = groups.map(g => g.lines.reduce((n, l) => n + l.chars.filter(ch => ink(ch.ch)).length, 0));
      const parts = groups.length > 1 ? splitRuns(p.runs, counts) : [p.runs];
      groups.forEach((g, i) => {
        if (!parts[i].length) return;
        const res = { ...layout(parts[i], g.lines, bs, big, L, spaceW), col: g.col };
        if (i === 0 && p.bullet && res.align === 'l') {
          res.bullet = p.bullet;
          res.bx -= p.bullet.w;
          res.bw += p.bullet.w;
        }
        out.push(res);
      });
    }
    const nodes = [...new Set(out.map(p => p.col))].map(cn => {
      const list = out.filter(p => p.col === cn);
      const x0 = Math.min(...list.map(p => p.bx));
      const x1 = Math.max(...list.map(p => p.bx + p.bw));
      list.forEach(p => {
        p.marL = p.bx - x0;
        p.marR = x1 - (p.bx + p.bw);
      });
      return { type: 'text', x: x0, w: x1 - x0, wrap: !list.every(p => p.lines <= 1), paras: list, role: null, name: c.name, at, tfs: [] };
    });
    if (nodes.length && !state.titleDone && slideEl.contains(el) && el.matches('.kn-title, h1')) {
      nodes[0].role = 'title';
      state.titleDone = true;
    }
    return [...caps, ...nodes];
  }

  function imgNode(el, s, c) {
    const r = rectOf(el.getBoundingClientRect());
    let v = intersect(r, { x: 0, y: 0, w: 1920, h: 1080 });
    for (const cl of c.clips) {
      if (!v) break;
      v = intersect(v, cl);
    }
    if (!v) return [];
    let clipRadius = null;
    c.clips.forEach((cl, i) => {
      if (near(v, cl, 3)) clipRadius = c.clipRadii[i];
    });
    const nw = el.naturalWidth || r.w;
    const nh = el.naturalHeight || r.h;
    const k = scaleOf(el);
    const cb = { x: r.x + (P(s.paddingLeft) + P(s.borderLeftWidth)) * k, y: r.y + (P(s.paddingTop) + P(s.borderTopWidth)) * k, w: r.w - (P(s.paddingLeft) + P(s.paddingRight) + P(s.borderLeftWidth) + P(s.borderRightWidth)) * k, h: r.h - (P(s.paddingTop) + P(s.paddingBottom) + P(s.borderTopWidth) + P(s.borderBottomWidth)) * k };
    let cw = cb.w;
    let ch = cb.h;
    const fit = s.objectFit;
    if (fit === 'cover' || fit === 'contain' || fit === 'scale-down' || fit === 'none') {
      let sc = fit === 'cover' ? Math.max(cb.w / nw, cb.h / nh) : Math.min(cb.w / nw, cb.h / nh);
      if (fit === 'none') sc = k;
      if (fit === 'scale-down') sc = Math.min(sc, k);
      cw = nw * sc;
      ch = nh * sc;
    }
    const pos = s.objectPosition.split(' ');
    const off = (p, free) => (p.endsWith('%') ? (Number.parseFloat(p) / 100) * free : P(p) * k);
    const content = { x: cb.x + off(pos[0] || '50%', cb.w - cw), y: cb.y + off(pos[1] || '50%', cb.h - ch), w: cw, h: ch };
    const vis = intersect(v, content);
    if (!vis) return [];
    const src = el.currentSrc || el.src;
    if (!/^data:image\/(png|jpe?g|gif|webp)/.test(src)) {
      const j = rasterJob(el, c, true, vis, 0);
      return j ? [j] : [];
    }
    const crop = { l: (vis.x - content.x) / content.w, t: (vis.y - content.y) / content.h, r: (content.x + content.w - vis.x - vis.w) / content.w, b: (content.y + content.h - vis.y - vis.h) / content.h };
    let geo = near(vis, r) ? geometry(radii(s, r, k), vis) : null;
    const cut = clipCut(vis, c, near(vis, r) ? radii(s, r, k) : [0, 0, 0, 0]);
    if (cut) geo = geometry(cut, vis);
    else if ((!geo || geo.prst === 'rect') && clipRadius) geo = geometry(clipRadius, vis);
    const sh = shadows(s.boxShadow).find(x => !x.inset);
    return [{ type: 'pic', src, ...vis, crop, geo: geo || { prst: 'rect' }, alpha: c.opacity, shadow: sh ? { x: sh.x * k, y: sh.y * k, blur: sh.blur * k, spread: sh.spread * k, c: sh.c } : null, name: c.name, ...base(c), descr: el.alt || '' }];
  }

  function canvasNode(el, c) {
    const r = rectOf(el.getBoundingClientRect());
    try {
      return [{ type: 'pic', src: el.toDataURL('image/png'), ...r, crop: null, geo: { prst: 'rect' }, alpha: c.opacity, shadow: null, name: c.name, ...base(c), descr: '' }];
    } catch {
      return [];
    }
  }

  // Icons and drawings: SVG with the computed styles written in, plus a PNG fallback for older PowerPoint.
  function svgNode(el, c) {
    const r = rectOf(el.getBoundingClientRect());
    if (r.w < 0.5 || r.h < 0.5) return [];
    const clone = el.cloneNode(true);
    const src = [el, ...el.querySelectorAll('*')];
    const dst = [clone, ...clone.querySelectorAll('*')];
    const defaults = { 'fill-opacity': '1', 'stroke-opacity': '1', opacity: '1', 'fill-rule': 'nonzero', stroke: 'none', 'stroke-linecap': 'butt', 'stroke-linejoin': 'miter', 'stroke-miterlimit': '4', 'stroke-dashoffset': '0px', 'stroke-dasharray': 'none', 'stop-opacity': '1' };
    const props = ['fill', 'fill-opacity', 'fill-rule', 'stroke', 'stroke-width', 'stroke-opacity', 'stroke-linecap', 'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset', 'opacity', 'stop-color', 'stop-opacity'];
    const remove = [];
    src.forEach((e, i) => {
      const cs = getComputedStyle(e);
      const d = dst[i];
      if (cs.display === 'none' || cs.visibility === 'hidden') {
        remove.push(d);
        return;
      }
      d.removeAttribute('class');
      d.removeAttribute('style');
      for (const a of Array.from(d.attributes)) if (a.name.startsWith('data-') || a.name === 'aria-hidden') d.removeAttribute(a.name);
      const draw = e.hasAttribute('pathLength');
      for (const p of props) {
        if (e === el && p !== 'fill' && p !== 'stroke' && p !== 'stroke-width') continue;
        let v = cs.getPropertyValue(p);
        if (!v || defaults[p] === v) continue;
        if (draw && (p === 'stroke-dasharray' || p === 'stroke-dashoffset')) continue;
        if (p === 'opacity' && e === el) continue;
        if (/^-?[\d.]+px$/.test(v)) v = String(Number.parseFloat(v));
        if (p === 'stroke-dasharray') v = v.replace(/px/g, '').replace(/,\s*/g, ' ');
        d.setAttribute(p, v);
      }
      if (draw) d.removeAttribute('pathLength');
      // pathLength units → user units (PowerPoint ignores pathLength), so dash patterns such as donut segments survive
      if (draw && typeof e.getTotalLength === 'function') {
        const total = e.getTotalLength();
        const k = total / (Number(e.getAttribute('pathLength')) || 1);
        const num = v => Number.parseFloat(String(v).replace(/^calc\(/, '').match(/-?[\d.]+(?:e-?\d+)?/)?.[0] || '0');
        const dash = cs.strokeDasharray && cs.strokeDasharray !== 'none' ? cs.strokeDasharray.split(/[\s,]+/).filter(Boolean).map(v => num(v) * k) : [];
        const offset = num(cs.strokeDashoffset) * k;
        // Visible stretches of a single-dash pattern along the path (dash, then gap, shifted by the offset).
        let visibleParts = null;
        if (dash.length === 1 || dash.length === 2) {
          const period = dash.length === 1 ? dash[0] * 2 : dash[0] + dash[1];
          if (period >= total - 0.5) {
            visibleParts = [];
            for (let n = -2; n <= 2; n += 1) {
              const a = Math.max(0, -offset + n * period);
              const b = Math.min(total, -offset + n * period + dash[0]);
              if (b - a > 0.01) visibleParts.push([a, b]);
            }
          }
        }
        let arcFrom = null;
        let arcTo = null;
        if (visibleParts && visibleParts.length === 1) [arcFrom, arcTo] = visibleParts[0];
        else if (visibleParts && visibleParts.length === 2 && visibleParts[0][0] < 0.02 && visibleParts[1][1] > total - 0.02) [arcFrom, arcTo] = [visibleParts[1][0], visibleParts[0][1] + total];
        if (visibleParts && !visibleParts.length) {
          d.setAttribute('stroke', 'none');
        } else if (arcFrom !== null && arcTo - arcFrom >= total - 0.5) {
          // fully drawn: plain stroke
        } else if (arcFrom !== null && e.localName === 'circle') {
          // One visible stretch on a circle (donut segment, progress ring): an arc path every SVG renderer draws alike.
          const cx = Number(e.getAttribute('cx')) || 0;
          const cy = Number(e.getAttribute('cy')) || 0;
          const rr = Number(e.getAttribute('r')) || 0;
          const from = arcFrom / rr;
          const sweep = (arcTo - arcFrom) / rr;
          const pt = a => `${(cx + rr * Math.cos(a)).toFixed(2)} ${(cy + rr * Math.sin(a)).toFixed(2)}`;
          const arc = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          for (const a of Array.from(d.attributes)) if (!['cx', 'cy', 'r'].includes(a.name)) arc.setAttribute(a.name, a.value);
          arc.setAttribute('d', `M ${pt(from)} A ${rr} ${rr} 0 ${sweep > Math.PI ? 1 : 0} 1 ${pt(from + sweep)}`);
          d.replaceWith(arc);
          dst[i] = arc;
        } else {
          if (dash.length) d.setAttribute('stroke-dasharray', dash.map(v => v.toFixed(2)).join(' '));
          if (offset) d.setAttribute('stroke-dashoffset', offset.toFixed(2));
        }
      }
      const node = dst[i];
      if (e.localName !== 'stop') {
        node.removeAttribute('stop-color');
        node.removeAttribute('stop-opacity');
      }
      for (const prop of ['fill', 'stroke']) {
        const v = node.getAttribute(prop);
        if (v && v.startsWith('url(')) node.setAttribute(prop, v.replace(/url\(["']?([^"')]+)["']?\)/, 'url($1)'));
      }
      // PowerPoint's SVG renderer ignores the alpha of rgba() colours: split them into colour + opacity
      for (const [prop, alphaProp] of [['fill', 'fill-opacity'], ['stroke', 'stroke-opacity'], ['stop-color', 'stop-opacity']]) {
        const c = color(node.getAttribute(prop));
        if (!c) continue;
        node.setAttribute(prop, `#${pxHex(c)}`);
        if (c.a < 0.999) node.setAttribute(alphaProp, String(Math.round(c.a * (Number.parseFloat(node.getAttribute(alphaProp) ?? '1') || 0) * 1000) / 1000));
      }
    });
    remove.forEach(d => d.remove());
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(Math.round(r.w * 100) / 100));
    clone.setAttribute('height', String(Math.round(r.h * 100) / 100));
    if (!clone.getAttribute('viewBox')) clone.setAttribute('viewBox', `0 0 ${el.width?.baseVal?.value || r.w} ${el.height?.baseVal?.value || r.h}`);
    return [{ type: 'svg', svg: new XMLSerializer().serializeToString(clone), ...r, alpha: c.opacity, name: c.name, ...base(c) }];
  }

  // CSS multi-column text: the column rules between the columns as thin shapes.
  function columnRules(el, s, c, r) {
    const n = Number.parseInt(s.columnCount, 10);
    const rule = color(s.columnRuleColor);
    if (!(n > 1) || !(P(s.columnRuleWidth) > 0) || s.columnRuleStyle === 'none' || !visible(rule)) return [];
    const k = scaleOf(el);
    const x = r.x + (P(s.paddingLeft) + P(s.borderLeftWidth)) * k;
    const y = r.y + (P(s.paddingTop) + P(s.borderTopWidth)) * k;
    const w = r.w - (P(s.paddingLeft) + P(s.paddingRight) + P(s.borderLeftWidth) + P(s.borderRightWidth)) * k;
    const h = r.h - (P(s.paddingTop) + P(s.paddingBottom) + P(s.borderTopWidth) + P(s.borderBottomWidth)) * k;
    const gap = (s.columnGap === 'normal' ? P(s.fontSize) : P(s.columnGap)) * k;
    const colW = (w - gap * (n - 1)) / n;
    const lw = P(s.columnRuleWidth) * k;
    return Array.from({ length: n - 1 }, (_, i) => ({ type: 'shape', x: x + (i + 1) * colW + (i + 0.5) * gap - lw / 2, y, w: lw, h, geo: { prst: 'rect' }, fill: { type: 'solid', c: rule }, line: null, shadow: null, alpha: c.opacity, name: c.name, ...base(c) }));
  }

  function chromeName(el) {
    if (!el.closest('.kn-chrome')) return null;
    if (el.matches('.kn-brand img')) return '!!kn-logo';
    if (el.matches('.kn-brand > div, .kn-brand strong')) return '!!kn-brand';
    if (el.matches('.kn-brand span')) return '!!kn-chapter';
    if (el.matches('.kn-counter')) return '!!kn-counter';
    if (el.matches('.kn-progress')) return '!!kn-progress';
    if (el.matches('.kn-top')) return '!!kn-top';
    return null;
  }

  function group(own, nodes) {
    if (!own || !nodes.length) return nodes;
    const key = `${atKey(own)}|${own.delay}`;
    if (!nodes.every(n => !n.at || `${atKey(n.at)}|${n.at.delay}` === key)) return nodes;
    if (nodes.length === 1) {
      nodes[0].at = own;
      return nodes;
    }
    if (nodes.some(n => n.role === 'title')) return nodes.map(n => ({ ...n, at: own }));
    nodes.forEach(n => {
      n.at = null;
    });
    return [{ type: 'group', children: nodes, at: own, name: null, tfs: [] }];
  }

  function visit(el, ctx) {
    if (el.nodeType !== 1) return [];
    const s = getComputedStyle(el);
    if (s.display === 'none' || el.matches('.kn-backdrop, script, style, template, [data-ui]')) return [];
    if (P(s.opacity) < 0.003) return [];
    const c = { ...ctx, opacity: ctx.opacity * (s.opacity === '' ? 1 : P(s.opacity)), name: chromeName(el) || ctx.name };
    const own = el.dataset.at !== undefined && slideEl.contains(el) ? atOf(el) : null;
    if (own) c.at = own;
    const tf = tfInfo(s);
    const r = rectOf(el.getBoundingClientRect());
    const wrap = nodes => group(own, nodes);
    const vertical = s.writingMode && !s.writingMode.startsWith('horizontal');
    if (s.filter !== 'none' || vertical || (s.clipPath && s.clipPath !== 'none') || (s.webkitMaskImage && s.webkitMaskImage !== 'none') || (s.mixBlendMode && s.mixBlendMode !== 'normal') || (tf && tf.atomic)) {
      if (el.localName === 'svg' && s.filter === 'none' && !vertical && !(tf && tf.atomic)) return wrap(svgNode(el, c));
      const soft = s.filter !== 'none' && !(tf && tf.atomic) ? softBlur(el, s) : 0;
      // A soft glow without text or pictures is decoration (see pxFlatten).
      const decor = soft >= 8 && !el.textContent.trim() && !NONTEXT.has(el.localName) && !el.querySelector([...NONTEXT].join(', '));
      const j = rasterJob(el, c, true, deepBounds(el), s.filter !== 'none' ? 140 : 60, { soft, decor });
      return wrap(j ? [j] : []);
    }
    if (tf && Math.abs(tf.angle) > 0.25) {
      if (Math.abs(tf.sx - 1) > 0.03 || Math.abs(tf.sy - 1) > 0.03) {
        const j = rasterJob(el, c, true, deepBounds(el), 60);
        return wrap(j ? [j] : []);
      }
      return wrap(rotated(el, s, c, tf));
    }
    if (tf && (Math.abs(tf.sx - 1) > 0.03 || Math.abs(tf.sy - 1) > 0.03) && el.textContent.trim() && (Math.abs(tf.sx - tf.sy) >= 0.03 || tf.sx < 0.7)) {
      const j = rasterJob(el, c, true, deepBounds(el), 60);
      return wrap(j ? [j] : []);
    }
    return wrap(inner(el, s, c, r));
  }

  // Stacking level among siblings. A wrapper without position, paint, text or a stacking context of its own (.kn-chrome
  // around the top bar) stacks at the level of its positioned children when they share one, as in the browser: the top
  // bar (z-index 5) stays above the slide, also above the opaque surface of a light slide.
  function zOf(n) {
    if (n.nodeType !== 1) return 0;
    const cs = getComputedStyle(n);
    if (cs.position !== 'static') return Number.parseInt(cs.zIndex, 10) || 0;
    if (cs.display === 'none' || P(cs.opacity) < 1 || ['transform', 'translate', 'rotate', 'scale'].some(p => cs[p] && cs[p] !== 'none') || cs.filter !== 'none' || cs.isolation === 'isolate' || (cs.mixBlendMode && cs.mixBlendMode !== 'normal')) return 0;
    if (hasPaint(n, cs) || Array.from(n.childNodes).some(k => k.nodeType === 3 && k.textContent.trim())) return 0;
    const zs = Array.from(n.children)
      .map(k => getComputedStyle(k))
      .filter(k => k.display !== 'none')
      .map(k => (k.position !== 'static' ? Number.parseInt(k.zIndex, 10) || 0 : 0));
    return zs.length && zs.every(z => z === zs[0]) ? zs[0] : 0;
  }

  function inner(el, s, c, r) {
    if (el.localName === 'img') return imgNode(el, s, c);
    if (el.localName === 'svg') return svgNode(el, c);
    if (el.localName === 'canvas') return canvasNode(el, c);
    if (NONTEXT.has(el.localName)) {
      const j = rasterJob(el, c, true, r, 0);
      return j ? [j] : [];
    }
    const out = [];
    if (s.visibility !== 'hidden') out.push(...ownPaint(el, s, c, r), ...columnRules(el, s, c, r));
    const c2 = { ...c };
    if (s.overflow !== 'visible' || s.overflowX !== 'visible' || s.overflowY !== 'visible') {
      c2.clips = [...c.clips, r];
      c2.clipRadii = [...c.clipRadii, radii(s, r, scaleOf(el))];
    }
    if (s.visibility !== 'hidden' && pureText(el, s)) {
      out.push(...textNode(el, c2));
      return out;
    }
    if (s.visibility !== 'hidden' && s.display === 'list-item') out.push(...markerNode(el, s, c2));
    const kids = Array.from(el.childNodes).map((n, i) => ({ n, i, z: zOf(n) }));
    kids.sort((a, b) => a.z - b.z || a.i - b.i);
    for (const { n } of kids) {
      if (n.nodeType === 3) {
        if (!n.textContent.trim() || s.visibility === 'hidden') continue;
        out.push(...textNode(el, c2, n));
      } else if (n.nodeType === 1) out.push(...visit(n, c2));
    }
    return out;
  }

  // Rotated boxes: children are measured unrotated, then the whole set is turned in PowerPoint.
  function rotated(el, s, c, tf) {
    const r1 = el.getBoundingClientRect();
    const c1 = { x: (r1.left + r1.width / 2 - OX) / K, y: (r1.top + r1.height / 2 - OY) / K };
    const saved = el.getAttribute('style');
    for (const p of ['transform', 'rotate', 'translate', 'scale', 'transition', 'animation']) el.style.setProperty(p, 'none', 'important');
    void el.offsetWidth;
    const r0 = rectOf(el.getBoundingClientRect());
    const c0 = { x: r0.x + r0.w / 2, y: r0.y + r0.h / 2 };
    const nodes = inner(el, s, { ...c, untf: [...c.untf, idOf(el)] }, r0);
    if (saved === null) el.removeAttribute('style');
    else el.setAttribute('style', saved);
    void el.offsetWidth;
    const t = { px: c0.x, py: c0.y, a: tf.angle, dx: c1.x - c0.x, dy: c1.y - c0.y };
    const apply = list =>
      list.forEach(n => {
        if (n.type === 'group') apply(n.children);
        else n.tfs.push(t);
      });
    apply(nodes);
    return nodes;
  }

  slideEl.querySelectorAll('.is-gone').forEach(e => e.classList.remove('is-gone'));
  const nodes = visit(canvas, { opacity: 1, clips: [], clipRadii: [], untf: [], at: null, name: null });
  if (measureSpan) measureSpan.remove();
  return { nodes, jobs };
}

/* Pictures of what PowerPoint cannot draw ------------------------------------------------------- */
function pxSvgDocument(host, css, extraClass = '') {
  const html = document.documentElement;
  const attrs = el => Array.from(el.attributes).filter(a => a.name === 'class' || a.name === 'lang' || a.name.startsWith('data-')).map(a => ` ${a.name}="${pxEsc(a.value)}"`).join('');
  host.classList.add(...extraClass.split(' ').filter(Boolean));
  const body = new XMLSerializer().serializeToString(host).replace(/left:\s*-40000px/, 'left: 0px');
  host.classList.remove(...extraClass.split(' ').filter(Boolean));
  const style = `${css}\n${PX_ISO_CSS}`.replace(/[&<>]/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><foreignObject x="0" y="0" width="1920" height="1080"><html xmlns="http://www.w3.org/1999/xhtml"${attrs(html)}><head><style>${style}</style></head><body${attrs(document.body)} style="margin:0;width:1920px;height:1080px">${body}</body></html></foreignObject></svg>`;
}

/** Renders an SVG document at twice the slide resolution. */
async function pxRender(svg, width = 3840, height = 2160) {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  await pxFrame();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0, width, height);
  return canvas;
}

const pxBlob = (canvas, type, quality) => new Promise(resolve => canvas.toBlob(resolve, type, quality));
const pxBytes = async blob => new Uint8Array(await blob.arrayBuffer());

async function pxBackground(host, css) {
  const frame = await pxRender(pxSvgDocument(host, css, 'pp-bg'));
  const out = document.createElement('canvas');
  out.width = 1920;
  out.height = 1080;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(frame, 0, 0, 1920, 1080);
  // The stage background is opaque: JPEG is a fraction of the PNG (gradients, star fields).
  const opaque = pxOpaque(ctx, 1920, 1080);
  return { type: opaque ? 'jpeg' : 'png', data: await pxBytes(await pxBlob(out, opaque ? 'image/jpeg' : 'image/png', 0.88)), canvas: out };
}

const PX_SOFT_PIXELS = 600000;
/** True when every sampled pixel is fully opaque. */
function pxOpaque(ctx, w, h) {
  try {
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let i = 3; i < data.length; i += 4 * 97) if (data[i] < 250) return false;
    return true;
  } catch {
    return false;
  }
}

/** Renders raster jobs in as few passes as possible (jobs that do not overlap share a pass). */
async function pxRasterize(host, css, jobs) {
  const results = new Array(jobs.length).fill(null);
  const passes = [];
  const overlaps = (a, b) => a.x < b.x + b.w + 2 && b.x < a.x + a.w + 2 && a.y < b.y + b.h + 2 && b.y < a.y + a.h + 2;
  jobs.forEach((job, index) => {
    const key = job.untf.join(',');
    const pass = passes.find(p => p.key === key && p.items.every(i => !overlaps(jobs[i].rect, job.rect) && !pxRelated(host, jobs[i].id, job.id)));
    if (pass) pass.items.push(index);
    else passes.push({ key, items: [index] });
  });
  for (const pass of passes) {
    const marked = [];
    const restore = [];
    for (const i of pass.items) {
      const el = host.querySelector(`[data-pp-id="${jobs[i].id}"]`);
      if (!el) continue;
      el.setAttribute('data-pp-on', '');
      if (jobs[i].deep) el.setAttribute('data-pp-deep', '');
      marked.push(el);
    }
    for (const id of pass.key ? pass.key.split(',') : []) {
      const el = host.querySelector(`[data-pp-id="${id}"]`);
      if (!el) continue;
      restore.push([el, el.getAttribute('style')]);
      for (const p of ['transform', 'rotate', 'translate', 'scale']) el.style.setProperty(p, 'none', 'important');
    }
    const svg = pxSvgDocument(host, css, 'pp-iso');
    marked.forEach(el => {
      el.removeAttribute('data-pp-on');
      el.removeAttribute('data-pp-deep');
    });
    restore.forEach(([el, style]) => (style === null ? el.removeAttribute('style') : el.setAttribute('style', style)));
    const frame = await pxRender(svg);
    for (const i of pass.items) results[i] = await pxCrop(frame, jobs[i]);
  }
  return results;
}

function pxRelated(host, a, b) {
  const ea = host.querySelector(`[data-pp-id="${a}"]`);
  const eb = host.querySelector(`[data-pp-id="${b}"]`);
  return Boolean(ea && eb && (ea.contains(eb) || eb.contains(ea)));
}

/** Cuts one job out of a 2× frame; trims transparent margins (except exact boxes); JPEG for large opaque parts. */
async function pxCrop(frame, job) {
  const s = frame.width / 1920;
  let { x, y, w, h } = job.rect;
  let sx = Math.max(0, Math.floor(x * s));
  let sy = Math.max(0, Math.floor(y * s));
  let sw = Math.min(frame.width - sx, Math.ceil(w * s));
  let sh = Math.min(frame.height - sy, Math.ceil(h * s));
  if (sw < 1 || sh < 1) return null;
  const ctx = frame.getContext('2d', { willReadFrequently: true });
  const data = ctx.getImageData(sx, sy, sw, sh).data;
  let minA = 255;
  let x0 = sw;
  let y0 = sh;
  let x1 = -1;
  let y1 = -1;
  for (let yy = 0; yy < sh; yy += 1) {
    for (let xx = 0; xx < sw; xx += 1) {
      const a = data[(yy * sw + xx) * 4 + 3];
      if (a < minA) minA = a;
      if (a > 3) {
        if (xx < x0) x0 = xx;
        if (xx > x1) x1 = xx;
        if (yy < y0) y0 = yy;
        if (yy > y1) y1 = yy;
      }
    }
  }
  if (x1 < 0) return null;
  if (!job.exact) {
    sx += x0;
    sy += y0;
    sw = x1 - x0 + 1;
    sh = y1 - y0 + 1;
  }
  x = sx / s;
  y = sy / s;
  w = sw / s;
  h = sh / s;
  const jpeg = minA >= 250 && sw * sh > 250000;
  // Large translucent parts (glows, blurred or shaded shapes) need no 2× pixels: up to 600,000 pixels (at least 1×)
  // keeps them sharp on a projector and the file small. PowerPoint scales the picture to the same box.
  let k = !jpeg && sw * sh > PX_SOFT_PIXELS ? Math.max(0.5, Math.sqrt(PX_SOFT_PIXELS / (sw * sh))) : 1;
  // A blurred part has no detail finer than its blur: one pixel per sixth of the blur radius (at most 1×) looks the
  // same once PowerPoint scales it up – a glow with blur(40px) needs 0.15×, not 2×.
  if (job.soft >= 3) k = Math.min(k, Math.min(1, 6 / job.soft) / s);
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(sw * k));
  out.height = Math.max(1, Math.round(sh * k));
  const octx = out.getContext('2d');
  octx.imageSmoothingQuality = 'high';
  octx.drawImage(frame, sx, sy, sw, sh, 0, 0, out.width, out.height);
  return { x, y, w, h, type: jpeg ? 'jpeg' : 'png', data: await pxBytes(await pxBlob(out, jpeg ? 'image/jpeg' : 'image/png', 0.86)), canvas: out };
}

/** PNG fallback of an SVG for PowerPoint before 2016 (newer versions draw the SVG): 2×, large drawings at most
    600,000 pixels (at least 1×). */
async function pxSvgPng(svg, w, h) {
  const k = Math.max(1, Math.min(2, Math.sqrt(PX_SOFT_PIXELS / Math.max(1, w * h))));
  const canvas = await pxRender(svg, Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)));
  return pxBytes(await pxBlob(canvas, 'image/png'));
}

/* Text metrics PowerPoint needs to match the browser -------------------------------------------- */
function pxKitFont(font, bold) {
  const style = bold ? 'bold' : 'regular';
  const faces = PX_FACES || [];
  return faces.find(f => f.typeface === font && f.style === style) || faces.find(f => f.typeface === font) || null;
}

/** Proportional digits get the spacing of tabular ones, standard ligatures their narrower width (PowerPoint applies neither). */
function pxAdjustRuns(runs) {
  const chars = [];
  runs.forEach((r, ri) => {
    if (r.br) chars.push([ri, null, 0]);
    else for (const ch of r.text) chars.push([ri, ch, 0]);
  });
  let indent = 0;
  let touched = false;
  for (let k = 0; k < chars.length; ) {
    const [ri, ch] = chars[k];
    const r = runs[ri];
    const kit = ch && Math.abs(r.spacing || 0) < 0.01 ? pxKitFont(r.font, r.bold) : null;
    let used = 1;
    if (kit && kit.liga) {
      for (const len of [3, 2]) {
        const seq = chars.slice(k, k + len);
        if (seq.length < len || seq.some(c => c[0] !== ri || c[1] === null)) continue;
        const delta = kit.liga[seq.map(c => c[1]).join('')];
        if (delta) {
          chars[k + len - 1][2] += delta * r.size;
          touched = true;
          used = len;
          break;
        }
      }
    }
    k += used;
  }
  chars.forEach(([ri, ch], i) => {
    const r = runs[ri];
    if (!ch || !/\d/.test(ch) || !r.tnum) return;
    const shift = pxKitFont(r.font, r.bold)?.tnum?.[ch];
    if (!shift) return;
    touched = true;
    if (i === 0) indent += shift[0] * r.size;
    else if (chars[i - 1][1] !== null) chars[i - 1][2] += shift[0] * r.size;
    chars[i][2] += shift[1] * r.size;
  });
  if (!touched) return { runs, indent: 0 };
  const out = [];
  for (const [ri, ch, extra] of chars) {
    const r = runs[ri];
    if (ch === null) {
      out.push(r);
      continue;
    }
    const last = out[out.length - 1];
    if (last && !last.br && last._ri === ri && Math.abs(last._ex - extra) < 1e-6) {
      last.text += ch;
      continue;
    }
    out.push({ ...r, text: ch, spacing: (r.spacing || 0) + extra, _ri: ri, _ex: extra, nokern: Boolean(/\d/.test(ch) && r.tnum) });
  }
  return { runs: out, indent };
}

/** Exact line spacing as PowerPoint applies it: line height in hundredths of a point and the baseline position.
   PowerPoint splits a single line (1.2 × font size) by the font's ascent/descent; a tighter line loses space at the
   top, a looser one puts the baseline at 75 %. Right at 1.2 × size the result is unstable, so we step aside. */
function pxLine(p) {
  const size = Math.round(p.size * 50) / 50;
  const single = 1.2 * size;
  let L = Math.round(p.L * 50) / 50;
  if (Math.abs(L - single) < 0.5) L = Math.round((single - 0.5) * 50) / 50;
  const descent = (single * (p.metric.normal - p.metric.ascent)) / p.metric.normal;
  const offset = L <= single ? Math.max(0.75 * L, L - descent) : 0.75 * L;
  return { L, offset };
}

/* OOXML ------------------------------------------------------------------------------------------ */
const pxHex = c => [c.r, c.g, c.b].map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('').toUpperCase();

function pxClr(c, alpha = 1) {
  const a = Math.max(0, Math.min(1, (c.a ?? 1) * alpha));
  return `<a:srgbClr val="${pxHex(c)}">${a < 0.999 ? `<a:alpha val="${Math.round(a * 100000)}"/>` : ''}</a:srgbClr>`;
}
const pxSolid = (c, alpha = 1) => `<a:solidFill>${pxClr(c, alpha)}</a:solidFill>`;

function pxGrad(g, alpha = 1) {
  const pts = g.stops.map(s => [s.pos, s.c]);
  const at = p => {
    if (p <= pts[0][0]) return pts[0][1];
    if (p >= pts[pts.length - 1][0]) return pts[pts.length - 1][1];
    for (let i = 1; i < pts.length; i += 1) {
      const [p0, c0] = pts[i - 1];
      const [p1, c1] = pts[i];
      if (p0 <= p && p <= p1) {
        const t = p1 === p0 ? 0 : (p - p0) / (p1 - p0);
        return { r: c0.r + (c1.r - c0.r) * t, g: c0.g + (c1.g - c0.g) * t, b: c0.b + (c1.b - c0.b) * t, a: c0.a + (c1.a - c0.a) * t };
      }
    }
    return pts[pts.length - 1][1];
  };
  const stops = [[0, at(0)], ...pts.filter(([p]) => p > 0 && p < 1), [1, at(1)]];
  const gs = stops.map(([p, c]) => `<a:gs pos="${Math.round(p * 100000)}">${pxClr(c, alpha)}</a:gs>`).join('');
  return `<a:gradFill rotWithShape="1"><a:gsLst>${gs}</a:gsLst><a:lin ang="${Math.round((((g.angle - 90) % 360) + 360) % 360 * 60000)}" scaled="0"/></a:gradFill>`;
}

const pxFill = (f, alpha = 1) => (!f ? '<a:noFill/>' : f.type === 'solid' ? pxSolid(f.c, alpha) : pxGrad(f, alpha));

function pxGeom(g = { prst: 'rect' }) {
  if (g.prst === 'roundRect') return `<a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val ${g.adj}"/></a:avLst></a:prstGeom>`;
  if (g.prst === 'round2SameRect') return `<a:prstGeom prst="round2SameRect"><a:avLst><a:gd name="adj1" fmla="val ${g.adj}"/><a:gd name="adj2" fmla="val ${g.adj2 || 0}"/></a:avLst></a:prstGeom>`;
  if (g.prst === 'cust') {
    const w = pxE(g.w);
    const h = pxE(g.h);
    const [tl, tr, br, bl] = g.rad.map(v => pxE(v));
    const pt = (x, y) => `<a:pt x="${x}" y="${y}"/>`;
    const arc = (rr, st) => (rr > 0 ? `<a:arcTo wR="${rr}" hR="${rr}" stAng="${st}" swAng="5400000"/>` : '');
    const path = `<a:moveTo>${pt(tl, 0)}</a:moveTo><a:lnTo>${pt(w - tr, 0)}</a:lnTo>${arc(tr, 16200000)}<a:lnTo>${pt(w, h - br)}</a:lnTo>${arc(br, 0)}<a:lnTo>${pt(bl, h)}</a:lnTo>${arc(bl, 5400000)}<a:lnTo>${pt(0, tl)}</a:lnTo>${arc(tl, 10800000)}<a:close/>`;
    return `<a:custGeom><a:avLst/><a:gdLst/><a:ahLst/><a:cxnLst/><a:rect l="l" t="t" r="r" b="b"/><a:pathLst><a:path w="${w}" h="${h}">${path}</a:path></a:pathLst></a:custGeom>`;
  }
  return `<a:prstGeom prst="${g.prst}"><a:avLst/></a:prstGeom>`;
}

function pxLineXml(ln, alpha = 1) {
  if (!ln) return '<a:ln><a:noFill/></a:ln>';
  const dash = { dashed: 'dash', dotted: 'sysDot' }[ln.dash];
  return `<a:ln w="${pxE(ln.w)}">${pxSolid(ln.c, alpha)}${dash ? `<a:prstDash val="${dash}"/>` : ''}</a:ln>`;
}

function pxShadow(sh, w, h, alpha = 1, inner = null) {
  if (!sh && !inner) return '';
  const place = x => {
    const dist = Math.hypot(x.x, x.y);
    const dir = (((Math.atan2(x.y, x.x) * 180) / Math.PI) % 360 + 360) % 360;
    return `blurRad="${pxE(x.blur)}" dist="${pxE(dist)}" dir="${Math.round(dir * 60000)}"`;
  };
  const inn = inner ? `<a:innerShdw ${place(inner)}>${pxClr(inner.c, alpha)}</a:innerShdw>` : '';
  if (!sh) return `<a:effectLst>${inn}</a:effectLst>`;
  const scale = Math.abs(sh.spread || 0) > 0.5 && w > 0 && h > 0 ? ` sx="${Math.round(((w + 2 * sh.spread) / w) * 100000)}" sy="${Math.round(((h + 2 * sh.spread) / h) * 100000)}"` : '';
  return `<a:effectLst>${inn}<a:outerShdw ${place(sh)}${scale} algn="ctr" rotWithShape="0">${pxClr(sh.c, alpha)}</a:outerShdw></a:effectLst>`;
}

function pxPlace(node, x, y, w, h) {
  let cx = x + w / 2;
  let cy = y + h / 2;
  let rot = 0;
  for (const t of node.tfs || []) {
    const a = (t.a * Math.PI) / 180;
    const dx = cx - t.px;
    const dy = cy - t.py;
    cx = t.px + dx * Math.cos(a) - dy * Math.sin(a) + t.dx;
    cy = t.py + dx * Math.sin(a) + dy * Math.cos(a) + t.dy;
    rot += t.a;
  }
  return { x: cx - w / 2, y: cy - h / 2, w, h, rot };
}

const pxXfrm = ({ x, y, w, h, rot = 0 }) => `<a:xfrm${Math.abs(rot) > 0.01 ? ` rot="${Math.round(((rot % 360) + 360) % 360 * 60000)}"` : ''}><a:off x="${pxE(x)}" y="${pxE(y)}"/><a:ext cx="${Math.max(1, pxE(w))}" cy="${Math.max(1, pxE(h))}"/></a:xfrm>`;

function pxRun(r, lang) {
  if (r.br) return `<a:br><a:rPr lang="${lang}" sz="${Math.max(100, Math.round((r.size || 20) * 50))}"/></a:br>`;
  const attrs = [`lang="${lang}"`, `sz="${Math.max(100, Math.round(r.size * 50))}"`, `b="${r.bold ? 1 : 0}"`, r.italic ? 'i="1"' : '', Math.abs(r.spacing || 0) > 0.01 ? `spc="${Math.round(r.spacing * 50)}"` : '', r.caps ? 'cap="all"' : 'cap="none"', r.underline ? 'u="sng"' : '', r.nokern ? 'kern="0"' : 'kern="100"', 'dirty="0"'].filter(Boolean).join(' ');
  const f = r.fill;
  const alpha = f.alpha ?? 1;
  const ln = r.stroke && r.stroke.c ? `<a:ln w="${pxE(r.stroke.w)}">${pxSolid(r.stroke.c, alpha)}</a:ln>` : '';
  const fill = f.type === 'solid' ? (f.c.a * alpha > 0.004 ? pxSolid(f.c, alpha) : '<a:noFill/>') : pxGrad(f, alpha);
  const font = pxEsc(r.font);
  return `<a:r><a:rPr ${attrs}>${ln}${fill}${r.shadow ? pxShadow(r.shadow, 0, 0, alpha) : ''}<a:latin typeface="${font}"/><a:cs typeface="${font}"/></a:rPr><a:t>${pxEsc(r.text)}</a:t></a:r>`;
}

function pxBullet(b, alpha = 1) {
  if (!b) return '<a:buNone/>';
  const clr = b.c ? `<a:buClr>${pxClr(b.c, alpha)}</a:buClr>` : '';
  if (b.auto) return `${clr}<a:buSzPct val="100000"/><a:buAutoNum type="${b.auto}" startAt="${b.start}"/>`;
  return `${clr}<a:buSzPct val="100000"/>${b.font ? `<a:buFont typeface="${pxEsc(b.font)}"/>` : ''}<a:buChar char="${pxEsc(b.char)}"/>`;
}

function pxText(node, sid, name, lang) {
  const lines = node.paras.map(pxLine);
  const tops = node.paras.map((p, i) => p.baseline - lines[i].offset);
  let end = tops[0];
  const spacing = node.paras.map((p, i) => {
    const spc = i === 0 ? 0 : Math.max(0, tops[i] - end);
    end += spc + p.lines * lines[i].L;
    return spc;
  });
  const box = pxPlace(node, node.x, tops[0], node.w, end - tops[0] + 2);
  const paras = node.paras
    .map((p, i) => {
      const { runs, indent } = pxAdjustRuns(p.runs);
      const hang = p.bullet ? p.bullet.w : 0;
      const ppr = `<a:pPr marL="${pxE((p.marL || 0) + hang)}" marR="${pxE(p.marR || 0)}" indent="${pxE(indent + (p.indent || 0) - hang)}" algn="${p.align}"><a:lnSpc><a:spcPts val="${Math.round(lines[i].L * 50)}"/></a:lnSpc><a:spcBef><a:spcPts val="${Math.round(spacing[i] * 50)}"/></a:spcBef><a:spcAft><a:spcPts val="0"/></a:spcAft>${pxBullet(p.bullet, runs.find(r => !r.br)?.fill?.alpha ?? 1)}</a:pPr>`;
      return `<a:p>${ppr}${runs.map(r => pxRun(r, lang)).join('')}<a:endParaRPr lang="${lang}" sz="${Math.round(p.size * 50)}" dirty="0"/></a:p>`;
    })
    .join('');
  const nv = node.role === 'title' ? `<p:nvSpPr><p:cNvPr id="${sid}" name="${pxEsc(name)}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="title"/></p:nvPr></p:nvSpPr>` : `<p:nvSpPr><p:cNvPr id="${sid}" name="${pxEsc(name)}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>`;
  const xml = `<p:sp>${nv}<p:spPr>${pxXfrm(box)}<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr><p:txBody><a:bodyPr vert="horz" wrap="${node.wrap ? 'square' : 'none'}" lIns="0" tIns="0" rIns="0" bIns="0" anchor="t" anchorCtr="0" rtlCol="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>${paras}</p:txBody></p:sp>`;
  return { xml, box };
}

class PxSlideWriter {
  constructor(slide, number, lang, media) {
    Object.assign(this, { slide, number, lang, media, sid: 1, anims: [], names: new Set(), rels: [], relOf: new Map() });
  }

  id() {
    this.sid += 1;
    return this.sid;
  }

  uname(base) {
    let name = base;
    for (let i = 2; this.names.has(name); i += 1) name = `${base} ${i}`;
    this.names.add(name);
    return name;
  }

  // One relationship per part: pictures with the same bytes share their media part (pxAddMedia).
  rel(target, type = 'image') {
    if (this.relOf.has(target)) return this.relOf.get(target);
    const rid = `rId${this.rels.length + 2}`;
    this.rels.push({ rid, target, type });
    this.relOf.set(target, rid);
    return rid;
  }

  mediaRel(key, make) {
    if (!this.media.has(key)) pxAddMedia(this.media, key, make());
    return this.rel(`../media/${this.media.get(key).name}`);
  }

  pic(sid, name, rid, box, { crop = null, geo = null, alpha = 1, shadow = null, svgRid = null, descr = '' } = {}) {
    const mod = alpha < 0.999 ? `<a:alphaModFix amt="${Math.round(alpha * 100000)}"/>` : '';
    const ext = svgRid ? `<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${svgRid}"/></a:ext></a:extLst>` : '';
    const src = crop && ['l', 't', 'r', 'b'].some(k => Math.abs(crop[k]) > 1e-4) ? `<a:srcRect ${['l', 't', 'r', 'b'].map(k => `${k}="${Math.round(crop[k] * 100000)}"`).join(' ')}/>` : '<a:srcRect/>';
    return `<p:pic><p:nvPicPr><p:cNvPr id="${sid}" name="${pxEsc(name)}" descr="${pxEsc(descr)}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr><p:blipFill><a:blip r:embed="${rid}">${mod}${ext}</a:blip>${src}<a:stretch><a:fillRect/></a:stretch></p:blipFill><p:spPr>${pxXfrm(box)}${pxGeom(geo || { prst: 'rect' })}<a:noFill/>${pxShadow(shadow, box.w, box.h)}</p:spPr></p:pic>`;
  }

  async node(node, top) {
    const sid = this.id();
    const chrome = (node.name || '').startsWith('!!') ? this.uname(node.name) : null;
    const n = String(this.number).padStart(2, '0');
    let res = null;
    let kind = 'sp';
    if (node.type === 'group') {
      const parts = [];
      for (const child of node.children) {
        const r = await this.node(child, false);
        if (r) parts.push(r);
      }
      if (!parts.length) return null;
      const x0 = Math.min(...parts.map(p => p.box.x));
      const y0 = Math.min(...parts.map(p => p.box.y));
      const x1 = Math.max(...parts.map(p => p.box.x + p.box.w));
      const y1 = Math.max(...parts.map(p => p.box.y + p.box.h));
      const box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      const ext = `<a:off x="${pxE(box.x)}" y="${pxE(box.y)}"/><a:ext cx="${Math.max(1, pxE(box.w))}" cy="${Math.max(1, pxE(box.h))}"/>`;
      res = { box, xml: `<p:grpSp><p:nvGrpSpPr><p:cNvPr id="${sid}" name="${pxEsc(this.uname(`${T('Gruppe', 'Group')} ${n}-${sid}`))}"/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm>${ext}<a:chOff x="${pxE(box.x)}" y="${pxE(box.y)}"/><a:chExt cx="${Math.max(1, pxE(box.w))}" cy="${Math.max(1, pxE(box.h))}"/></a:xfrm></p:grpSpPr>${parts.map(p => p.xml).join('')}</p:grpSp>` };
      kind = 'grp';
    } else if (node.type === 'text') {
      const label = node.paras
        .map(p => p.runs.map(r => r.text || ' ').join(''))
        .join(' ')
        .slice(0, 28)
        .trim();
      res = pxText(node, sid, chrome || this.uname(`${node.role === 'title' ? T('Titel', 'Title') : 'Text'} ${n}-${sid} ${label}`), this.lang);
    } else if (node.type === 'shape') {
      const box = pxPlace(node, node.x, node.y, node.w, node.h);
      const a = node.alpha ?? 1;
      res = { box, xml: `<p:sp><p:nvSpPr><p:cNvPr id="${sid}" name="${pxEsc(chrome || this.uname(`${T('Form', 'Shape')} ${n}-${sid}`))}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr><p:spPr>${pxXfrm(box)}${pxGeom(node.geo)}${pxFill(node.fill, a)}${pxLineXml(node.line, a)}${pxShadow(node.shadow, box.w, box.h, a, node.inner)}</p:spPr><p:txBody><a:bodyPr rtlCol="0" anchor="ctr"/><a:lstStyle/><a:p><a:endParaRPr lang="${this.lang}" dirty="0"/></a:p></p:txBody></p:sp>` };
    } else if (node.type === 'pic') {
      if (!this.media.has(`src:${node.src}`)) pxAddMedia(this.media, `src:${node.src}`, await pxMediaFromDataUrl(node.src, this.media.size));
      const rid = this.mediaRel(`src:${node.src}`, () => null);
      const box = pxPlace(node, node.x, node.y, node.w, node.h);
      res = { box, xml: this.pic(sid, chrome || this.uname(`${T('Bild', 'Picture')} ${n}-${sid}`), rid, box, { crop: node.crop, geo: node.geo, alpha: node.alpha ?? 1, shadow: node.shadow, descr: node.descr }) };
      kind = 'pic';
    } else if (node.type === 'raster') {
      const r = this.slide.rasters[node.job];
      if (!r) return null;
      const key = `raster:${this.number}:${node.job}`;
      const rid = this.mediaRel(key, () => ({ name: `image${this.media.size + 1}.${r.type}`, data: r.data, type: r.type }));
      const box = pxPlace(node, r.x, r.y, r.w, r.h);
      res = { box, xml: this.pic(sid, chrome || this.uname(`${T('Grafik', 'Graphic')} ${n}-${sid}`), rid, box) };
      kind = 'pic';
    } else if (node.type === 'svg') {
      const key = `svg:${node.svg}`;
      if (!this.media.has(`${key}:png`)) pxAddMedia(this.media, `${key}:png`, { name: `image${this.media.size + 1}.png`, data: await pxSvgPng(node.svg, node.w, node.h), type: 'png' });
      const rid = this.mediaRel(`${key}:png`, () => null);
      const svgRid = this.mediaRel(key, () => ({ name: `image${this.media.size + 1}.svg`, data: new TextEncoder().encode(node.svg), type: 'svg' }));
      const box = pxPlace(node, node.x, node.y, node.w, node.h);
      res = { box, xml: this.pic(sid, chrome || this.uname(`Icon ${n}-${sid}`), rid, box, { alpha: node.alpha ?? 1, svgRid }) };
      kind = 'pic';
    }
    if (res && top && node.at) this.anims.push({ spid: sid, kind, ...node.at });
    return res;
  }
}

/** Adds a picture to the package under `key`. Same bytes as a picture already there (the logo on every slide, a planet
    that comes back, the same background) → the key points to that one media part. */
const PX_SAME = new WeakMap();
function pxAddMedia(media, key, item) {
  const same = item && item.data ? pxKnownMedia(media, item.data, item.type) : null;
  if (same) {
    if (item.canvas && !same.canvas) same.canvas = item.canvas;
    media.set(key, same);
    return same;
  }
  if (item && item.data) {
    const sig = `${item.type}:${item.data.length}:${pxCrc32(item.data)}`;
    const seen = PX_SAME.get(media);
    seen.set(sig, [...(seen.get(sig) || []), item]);
  }
  media.set(key, item);
  return item;
}

/** The media item with exactly these bytes, if the package has one. */
function pxKnownMedia(media, data, type) {
  if (!PX_SAME.has(media)) PX_SAME.set(media, new Map());
  const list = PX_SAME.get(media).get(`${type}:${data.length}:${pxCrc32(data)}`) || [];
  return list.find(other => other.data.length === data.length && other.data.every((byte, i) => byte === data[i])) || null;
}

/** Pictures for the package. GIF, WebP and AVIF become JPEG when they are opaque (photos), else PNG; at most 2560 px. */
async function pxMediaFromDataUrl(src, count) {
  const m = src.match(/^data:([^;,]+)(;base64)?,(.*)$/s);
  const raw = m ? (m[2] ? pxB64(m[3]) : new TextEncoder().encode(decodeURIComponent(m[3]))) : new Uint8Array();
  if (m && /gif|webp|avif/.test(m[1])) {
    try {
      const img = new Image();
      img.src = src;
      await img.decode();
      const scale = Math.min(1, 2560 / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const type = pxOpaque(ctx, canvas.width, canvas.height) ? 'jpeg' : 'png';
      return { name: `image${count + 1}.${type}`, data: await pxBytes(await pxBlob(canvas, `image/${type}`, 0.88)), type };
    } catch {
      return { name: `image${count + 1}.png`, data: raw, type: 'png', convert: src };
    }
  }
  const type = m && /jpe?g/.test(m[1]) ? 'jpeg' : 'png';
  return { name: `image${count + 1}.${type}`, data: raw, type };
}

/* Animations: click steps become PowerPoint's main sequence ------------------------------------- */
function pxTiming(anims) {
  if (!anims.length) return '';
  let next = 2;
  const id = () => (next += 1);
  const tgt = spid => `<p:tgtEl><p:spTgt spid="${spid}"/></p:tgtEl>`;
  const show = (spid, val = 'visible', delay = 0) => `<p:set><p:cBhvr><p:cTn id="${id()}" dur="1" fill="hold"><p:stCondLst><p:cond delay="${delay}"/></p:stCondLst></p:cTn>${tgt(spid)}<p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="${val}"/></p:to></p:set>`;
  const prop = (spid, name, from, to, dur) => `<p:anim calcmode="lin" valueType="num"><p:cBhvr><p:cTn id="${id()}" dur="${dur}" decel="100000" fill="hold"/>${tgt(spid)}<p:attrNameLst><p:attrName>${name}</p:attrName></p:attrNameLst></p:cBhvr><p:tavLst><p:tav tm="0"><p:val><p:strVal val="${from}"/></p:val></p:tav><p:tav tm="100000"><p:val><p:strVal val="${to}"/></p:val></p:tav></p:tavLst></p:anim>`;
  const fade = (spid, dur, out = false) => `<p:animEffect transition="${out ? 'out' : 'in'}" filter="fade"><p:cBhvr><p:cTn id="${id()}" dur="${dur}"/>${tgt(spid)}</p:cBhvr></p:animEffect>`;
  const entrance = (a, nodeType) => {
    const fx = a.fx || 'up';
    let preset = 42;
    let sub = 0;
    let body;
    if (['up', 'down', 'left', 'right'].includes(fx)) {
      const dx = { left: -0.025, right: 0.025 }[fx] || 0;
      const dy = { up: 0.024, down: -0.028 }[fx] || 0;
      const shift = (axis, d) => (d ? `#${axis}${d > 0 ? '+' : ''}${d.toFixed(3)}` : `#${axis}`);
      body = show(a.spid) + fade(a.spid, 700) + prop(a.spid, 'ppt_x', shift('ppt_x', dx), '#ppt_x', 900) + prop(a.spid, 'ppt_y', shift('ppt_y', dy), '#ppt_y', 900);
      preset = fx === 'down' ? 47 : 42;
    } else if (fx === 'fade') {
      preset = 10;
      body = show(a.spid) + fade(a.spid, 700);
    } else if (['wipe', 'draw', 'grow'].includes(fx)) {
      preset = 22;
      sub = 8;
      body = `${show(a.spid)}<p:animEffect transition="in" filter="wipe(left)"><p:cBhvr><p:cTn id="${id()}" dur="${fx === 'draw' ? 1200 : 900}" decel="100000"/>${tgt(a.spid)}</p:cBhvr></p:animEffect>`;
    } else if (['pop', 'zoom'].includes(fx)) {
      preset = 53;
      sub = 16;
      const f = fx === 'pop' ? '0.6' : '1.12';
      body = show(a.spid) + prop(a.spid, 'ppt_w', `#ppt_w*${f}`, '#ppt_w', 800) + prop(a.spid, 'ppt_h', `#ppt_h*${f}`, '#ppt_h', 800) + fade(a.spid, 600);
    } else {
      preset = 1;
      body = show(a.spid);
    }
    return `<p:par><p:cTn id="${id()}" presetID="${preset}" presetClass="entr" presetSubtype="${sub}" fill="hold" grpId="0" nodeType="${nodeType}"><p:stCondLst><p:cond delay="${Math.round(a.delay || 0)}"/></p:stCondLst><p:childTnLst>${body}</p:childTnLst></p:cTn></p:par>`;
  };
  const exit = (a, nodeType) => `<p:par><p:cTn id="${id()}" presetID="10" presetClass="exit" presetSubtype="0" fill="hold" grpId="1" nodeType="${nodeType}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${fade(a.spid, 500, true)}${show(a.spid, 'hidden', 499)}</p:childTnLst></p:cTn></p:par>`;
  const last = Math.max(0, ...anims.map(a => a.at), ...anims.filter(a => a.until !== null && a.until !== undefined).map(a => a.until));
  const steps = [];
  for (let step = 0; step <= last; step += 1) {
    const enter = anims.filter(a => a.at === step).sort((a, b) => (a.delay || 0) - (b.delay || 0));
    const leave = anims.filter(a => a.until === step);
    if (!enter.length && !leave.length) continue;
    const outer = id();
    const innerId = id();
    const effects = [...enter.map((a, i) => entrance(a, step === 0 || i > 0 ? 'withEffect' : 'clickEffect')), ...leave.map((a, j) => exit(a, step > 0 && !enter.length && j === 0 ? 'clickEffect' : 'withEffect'))];
    const cond = step === 0 ? '<p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond>' : '<p:cond delay="indefinite"/>';
    steps.push(`<p:par><p:cTn id="${outer}" fill="hold"><p:stCondLst>${cond}</p:stCondLst><p:childTnLst><p:par><p:cTn id="${innerId}" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${effects.join('')}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par>`);
  }
  const bld = anims.filter(a => a.kind === 'sp').map(a => `<p:bldP spid="${a.spid}" grpId="0" animBg="1"/>${a.until !== null && a.until !== undefined ? `<p:bldP spid="${a.spid}" grpId="1" animBg="1"/>` : ''}`).join('');
  return `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>${steps.join('')}</p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst>${bld ? `<p:bldLst>${bld}</p:bldLst>` : ''}</p:timing>`;
}

// Morph keeps the header, logo and progress bar in place between slides; older PowerPoint versions fade.
const PX_TRANSITION = '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"><mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" Requires="p159"><p:transition spd="slow" p14:dur="700"><p159:morph option="byObject"/></p:transition></mc:Choice><mc:Fallback><p:transition spd="fast"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>';

/* Package ---------------------------------------------------------------------------------------- */
async function pxPackage(slides, media, lang, metrics) {
  const langTag = lang === 'de' ? 'de-DE' : lang === 'en' ? 'en-US' : lang;
  const files = await pxMasterFiles(lang);
  const dec = new TextDecoder();
  const enc = new TextEncoder();
  const text = name => dec.decode(files.get(name));
  const put = (name, value) => files.set(name, typeof value === 'string' ? enc.encode(value) : value);
  // Layouts by name (English names for English decks)
  const layouts = new Map();
  for (const name of files.keys()) {
    if (!/^ppt\/slideLayouts\/slideLayout\d+\.xml$/.test(name)) continue;
    let xml = text(name);
    const de = (xml.match(/<p:cSld name="([^"]*)"/) || [])[1] || '';
    if (lang !== 'de' && PX_LAYOUTS_EN[de]) {
      xml = xml.replace(`<p:cSld name="${de}"`, `<p:cSld name="${pxEsc(PX_LAYOUTS_EN[de])}"`);
      put(name, xml);
    }
    layouts.set(de, name.split('/').pop());
  }
  const layoutFor = slide => {
    const kind = { title: 'Titel', chapter: 'Kapitel', closing: 'Abschluss' }[slide.layout] || 'Nur Titel';
    const want = `${kind} ${slide.light ? 'hell' : 'dunkel'}`;
    return layouts.get(want) || layouts.get('Nur Titel dunkel') || [...layouts.values()][0];
  };
  const notesMaster = [...files.keys()].find(name => /^ppt\/notesMasters\/notesMaster\d+\.xml$/.test(name));
  const contentTypes = [];
  const presRels = [];
  const sldIds = [];
  const used = new Set();
  for (const [i, slide] of slides.entries()) {
    const number = i + 1;
    const writer = new PxSlideWriter(slide, number, langTag, media);
    // The largest text becomes the title placeholder when the slide has no heading.
    if (!slide.nodes.some(n => n.role === 'title')) {
      const texts = slide.nodes.filter(n => n.type === 'text' && !(n.name || '').startsWith('!!'));
      if (texts.length) texts.reduce((a, b) => (Math.max(...b.paras.map(p => p.size)) > Math.max(...a.paras.map(p => p.size)) ? b : a)).role = 'title';
    }
    const bgRid = writer.mediaRel(slide.bg, () => null);
    const parts = [];
    for (const node of slide.nodes) {
      const r = await writer.node(node, true);
      if (r) parts.push(r.xml);
    }
    const timing = pxTiming(writer.anims);
    const xml = `${PX_XML}<p:sld ${PX_NS} showMasterSp="0"${slide.hidden ? ' show="0"' : ''}><p:cSld><p:bg><p:bgPr><a:blipFill dpi="0" rotWithShape="1"><a:blip r:embed="${bgRid}"/><a:srcRect/><a:stretch><a:fillRect/></a:stretch></a:blipFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${parts.join('')}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>${PX_TRANSITION}${timing}</p:sld>`;
    put(`ppt/slides/slide${number}.xml`, xml);
    writer.rels.forEach(r => used.add(r.target));
    const rels = [`<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/${layoutFor(slide)}"/>`, ...writer.rels.map(r => `<Relationship Id="${r.rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${r.target}"/>`)];
    if (slide.notes && notesMaster) {
      const notesRid = `rId${writer.rels.length + 2}`;
      rels.push(`<Relationship Id="${notesRid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide${number}.xml"/>`);
      const paras = slide.notes
        .replace(/\*\*|__|`/g, '')
        .split(/\r?\n/)
        .map(line => `<a:p><a:r><a:rPr lang="${langTag}" dirty="0"/><a:t>${pxEsc(line)}</a:t></a:r></a:p>`)
        .join('');
      put(`ppt/notesSlides/notesSlide${number}.xml`, `${PX_XML}<p:notes ${PX_NS}><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/><p:sp><p:nvSpPr><p:cNvPr id="2" name="Slide Image Placeholder 1"/><p:cNvSpPr><a:spLocks noGrp="1" noRot="1" noChangeAspect="1"/></p:cNvSpPr><p:nvPr><p:ph type="sldImg"/></p:nvPr></p:nvSpPr><p:spPr/></p:sp><p:sp><p:nvSpPr><p:cNvPr id="3" name="Notes Placeholder 2"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr><p:spPr/><p:txBody><a:bodyPr/><a:lstStyle/>${paras}</p:txBody></p:sp></p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`);
      put(`ppt/notesSlides/_rels/notesSlide${number}.xml.rels`, `${PX_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/${notesMaster.split('/').pop()}"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide${number}.xml"/></Relationships>`);
      contentTypes.push(`<Override PartName="/ppt/notesSlides/notesSlide${number}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>`);
    }
    put(`ppt/slides/_rels/slide${number}.xml.rels`, `${PX_XML}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
    contentTypes.push(`<Override PartName="/ppt/slides/slide${number}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`);
    presRels.push(`slides/slide${number}.xml`);
    sldIds.push(number);
  }
  // Media (GIF and WebP are converted, PowerPoint gets PNG): each part once, only parts a slide uses
  for (const item of new Set(media.values())) {
    if (!item || !used.has(`../media/${item.name}`)) continue;
    if (item.convert) {
      const img = new Image();
      img.src = item.convert;
      await img.decode();
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext('2d').drawImage(img, 0, 0);
      item.data = await pxBytes(await pxBlob(canvas, 'image/png'));
    }
    put(`ppt/media/${item.name}`, item.data);
  }
  // Fonts
  const fonts = [];
  for (const [i, font] of (await pxEmbeddedFonts()).entries()) {
    put(`ppt/fonts/font${i + 1}.fntdata`, font.data);
    fonts.push({ ...font, part: `fonts/font${i + 1}.fntdata` });
  }
  // presentation.xml and its relationships
  let rels = text('ppt/_rels/presentation.xml.rels').replace(/<Relationship [^>]*relationships\/(slide|font)"[^>]*\/>/g, '');
  let nextRid = Math.max(0, ...Array.from(rels.matchAll(/Id="rId(\d+)"/g), m => Number(m[1]))) + 1;
  const slideRids = presRels.map(target => {
    const rid = `rId${nextRid++}`;
    rels = rels.replace('</Relationships>', `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="${target}"/></Relationships>`);
    return rid;
  });
  const families = new Map();
  for (const font of fonts) {
    const rid = `rId${nextRid++}`;
    rels = rels.replace('</Relationships>', `<Relationship Id="${rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/font" Target="${font.part}"/></Relationships>`);
    if (!families.has(font.typeface)) families.set(font.typeface, { font, styles: {} });
    families.get(font.typeface).styles[font.style] = rid;
  }
  put('ppt/_rels/presentation.xml.rels', rels);
  let pres = text('ppt/presentation.xml').replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>|<p:sldIdLst\/>/, '').replace(/<p:embeddedFontLst>[\s\S]*?<\/p:embeddedFontLst>/, '');
  const sldIdLst = `<p:sldIdLst>${slideRids.map((rid, i) => `<p:sldId id="${256 + i}" r:id="${rid}"/>`).join('')}</p:sldIdLst>`;
  // Schema order: sldMasterIdLst, notesMasterIdLst, handoutMasterIdLst, sldIdLst, sldSz – the slide list goes right before sldSz.
  pres = pres.replace('<p:sldSz ', `${sldIdLst}<p:sldSz `);
  const fontList = `<p:embeddedFontLst>${[...families.values()].map(({ font, styles }) => `<p:embeddedFont><p:font typeface="${pxEsc(font.typeface)}" panose="${font.panose}" pitchFamily="${font.pitch}" charset="0"/>${['regular', 'bold'].filter(s => styles[s]).map(s => `<p:${s} r:id="${styles[s]}"/>`).join('')}</p:embeddedFont>`).join('')}</p:embeddedFontLst>`;
  pres = pres.replace(/(<p:notesSz[^>]*\/>)/, `$1${fontList}`).replace(/\ssaveSubsetFonts="[^"]*"/, '');
  if (!/embedTrueTypeFonts=/.test(pres)) pres = pres.replace('<p:presentation ', '<p:presentation embedTrueTypeFonts="1" ');
  put('ppt/presentation.xml', pres);
  // Content types and document properties
  let types = text('[Content_Types].xml');
  for (const [ext, type] of [['png', 'image/png'], ['jpeg', 'image/jpeg'], ['svg', 'image/svg+xml'], ['fntdata', 'application/x-fontdata']]) {
    if (!types.includes(`Extension="${ext}"`)) types = types.replace('<Default ', `<Default Extension="${ext}" ContentType="${type}"/><Default `);
  }
  types = types.replace('</Types>', `${contentTypes.join('')}</Types>`);
  put('[Content_Types].xml', types);
  if (files.has('docProps/core.xml')) {
    const title = pxEsc(String(localized(DECK.meta).title || DECK.meta.title || '').replace(/[*=`]/g, ''));
    let core = text('docProps/core.xml');
    core = /<dc:title>/.test(core) ? core.replace(/<dc:title>[\s\S]*?<\/dc:title>/, `<dc:title>${title}</dc:title>`) : core.replace('</cp:coreProperties>', `<dc:title>${title}</dc:title></cp:coreProperties>`);
    core = core.replace(/<dcterms:modified[^>]*>[\s\S]*?<\/dcterms:modified>/, `<dcterms:modified xsi:type="dcterms:W3CDTF">${new Date().toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:modified>`);
    put('docProps/core.xml', core);
  }
  if (files.has('docProps/app.xml')) put('docProps/app.xml', text('docProps/app.xml').replace(/<Slides>\d+<\/Slides>/, `<Slides>${slides.length}</Slides>`).replace(/<Notes>\d+<\/Notes>/, `<Notes>${slides.filter(s => s.notes).length}</Notes>`).replace(/<HiddenSlides>\d+<\/HiddenSlides>/, `<HiddenSlides>${slides.filter(s => s.hidden).length}</HiddenSlides>`));
  const order = ['[Content_Types].xml', ...[...files.keys()].filter(name => name !== '[Content_Types].xml')];
  return pxZip(order.map(name => ({ name, data: files.get(name), store: /\.(png|jpe?g)$/i.test(name) })));
}

/* ZIP writer ------------------------------------------------------------------------------------- */
const PX_CRC = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function pxCrc32(bytes) {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) c = PX_CRC[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

async function pxZip(entries) {
  const enc = new TextEncoder();
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const parts = [];
  const central = [];
  let offset = 0;
  for (const entry of entries) {
    const name = enc.encode(entry.name);
    const data = entry.data || new Uint8Array();
    const crc = pxCrc32(data);
    const body = entry.store ? data : await pxPipe(data, new CompressionStream('deflate-raw'));
    const method = entry.store ? 0 : 8;
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true);
    local.setUint16(8, method, true);
    local.setUint16(10, time, true);
    local.setUint16(12, date, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, body.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, name.length, true);
    parts.push(new Uint8Array(local.buffer), name, body);
    const dir = new DataView(new ArrayBuffer(46));
    dir.setUint32(0, 0x02014b50, true);
    dir.setUint16(4, 20, true);
    dir.setUint16(6, 20, true);
    dir.setUint16(8, 0x0800, true);
    dir.setUint16(10, method, true);
    dir.setUint16(12, time, true);
    dir.setUint16(14, date, true);
    dir.setUint32(16, crc, true);
    dir.setUint32(20, body.length, true);
    dir.setUint32(24, data.length, true);
    dir.setUint16(28, name.length, true);
    dir.setUint32(42, offset, true);
    central.push(new Uint8Array(dir.buffer), name);
    offset += 30 + name.length + body.length;
  }
  const size = central.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, size, true);
  end.setUint32(16, offset, true);
  return new Blob([...parts, ...central, new Uint8Array(end.buffer)], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' });
}

