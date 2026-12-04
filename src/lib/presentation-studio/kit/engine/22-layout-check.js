/* Layout check: finds text outside the slide, clipped text, unintended overlaps, odd icon sizes and tight edges.
   Overlaps inside an element with data-overlap are intended and skipped. Also used headless by the MCP server. */
let qaHost = null;

function qaLabel(node) {
  const text = (node.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 48);
  const name = node.dataset.name || node.dataset.f || node.dataset.item || node.dataset.el || (typeof node.className === 'string' ? node.className.split(' ').find(cls => cls && !cls.startsWith('is-')) : '') || node.tagName.toLowerCase();
  return text ? `${name} „${text}“` : name;
}

const ownText = node => Array.from(node.childNodes).some(child => child.nodeType === 3 && child.nodeValue.trim());

function analyzeSlide(index) {
  if (!qaHost) {
    qaHost = document.createElement('div');
    qaHost.className = 'kn-measure kn-static';
    // The fit host is invisible; this one must be visible to the checks (it still sits off screen).
    qaHost.style.visibility = 'visible';
    qaHost.setAttribute('aria-hidden', 'true');
    document.body.appendChild(qaHost);
  }
  const slide = DECK.slides[index];
  qaHost.innerHTML = '';
  const fit = fitFor(slide, index);
  const { el, builds } = slideElementFor(slide, index, { static: true, fit });
  applyBuild(el, builds - 1);
  qaHost.appendChild(el);
  const box = el.getBoundingClientRect();
  const sx = box.width / 1920 || 1;
  const rel = rect => ({ x: Math.round((rect.left - box.left) / sx), y: Math.round((rect.top - box.top) / sx), w: Math.round(rect.width / sx), h: Math.round(rect.height / sx) });
  const findings = [];
  const add = (type, severity, node, message, rect) => findings.push({ slide: index + 1, slide_id: slide.id || null, type, severity, element: node ? qaLabel(node) : '', key: node ? selectionKey(node) : null, rect: rect ? rel(rect) : null, message });
  const visible = (node, decorative = false) => {
    const style = getComputedStyle(node);
    const rect = node.getBoundingClientRect();
    // Only look inside the slide: the off-screen host itself is aria-hidden.
    const hidden = node.closest(decorative ? '.is-gone, [data-hidden], [data-ui]' : '.is-gone, [data-hidden], [data-ui], [aria-hidden="true"]');
    if (rect.width <= 1 || rect.height <= 1 || style.visibility === 'hidden' || style.display === 'none' || (hidden && el.contains(hidden))) return false;
    let opacity = 1;
    for (let up = node; up && up !== el.parentElement; up = up.parentElement) opacity *= Number(getComputedStyle(up).opacity);
    return opacity > 0.05;
  };
  const texts = Array.from(el.querySelectorAll('*')).filter(node => ownText(node) && visible(node) && !['STYLE', 'SCRIPT'].includes(node.tagName));

  for (const node of texts) {
    const rect = node.getBoundingClientRect();
    if (rect.right > box.right + 2 || rect.bottom > box.bottom + 2 || rect.left < box.left - 2 || rect.top < box.top - 2) {
      add('outside', 'error', node, T('Text ragt über den Folienrand hinaus.', 'Text extends beyond the slide edge.'), rect);
      continue;
    }
    for (let parent = node.parentElement; parent && parent !== el; parent = parent.parentElement) {
      const overflow = getComputedStyle(parent).overflow;
      if (overflow === 'visible') continue;
      const clip = parent.getBoundingClientRect();
      if (rect.bottom > clip.bottom + 3 || rect.right > clip.right + 3) add('clipped', 'error', node, T('Text wird abgeschnitten.', 'Text is clipped.'), rect);
      break;
    }
    const size = Number.parseFloat(getComputedStyle(node).fontSize) / sx;
    if (size < 14) add('small', 'warning', node, T(`Sehr kleine Schrift (${Math.round(size)} px).`, `Very small text (${Math.round(size)} px).`), rect);
    if (rect.left - box.left < 40 * sx || box.right - rect.right < 40 * sx || box.bottom - rect.bottom < 30 * sx) {
      if (!slide.bleed && !node.closest('.kn-layer')) add('edge', 'info', node, T('Text sehr nah am Folienrand.', 'Text very close to the slide edge.'), rect);
    }
  }

  const candidates = texts.slice(0, 160);
  // Overlaps compare where the text really is (its line boxes), not the often wider element box; this also handles text flowing over columns.
  const lineBoxes = node => {
    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = Array.from(range.getClientRects()).filter(rect => rect.width > 1 && rect.height > 1);
    return rects.length ? rects : [node.getBoundingClientRect()];
  };
  const areaOf = rects => rects.reduce((sum, rect) => sum + rect.width * rect.height, 0);
  const boxes = candidates.map(lineBoxes);
  for (let i = 0; i < candidates.length; i += 1) {
    const a = candidates[i];
    for (let j = i + 1; j < candidates.length; j += 1) {
      const b = candidates[j];
      if (a.contains(b) || b.contains(a) || a.closest('[data-overlap]') || b.closest('[data-overlap]')) continue;
      let shared = 0;
      let hit = null;
      for (const ra of boxes[i]) {
        for (const rb of boxes[j]) {
          const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
          const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
          if (w <= 2 || h <= 2) continue;
          shared += w * h;
          hit = hit || { left: Math.max(ra.left, rb.left), top: Math.max(ra.top, rb.top), width: w, height: h };
        }
      }
      if (hit && shared / Math.min(areaOf(boxes[i]), areaOf(boxes[j])) > 0.18) add('overlap', 'warning', a, T(`Überlagert ${qaLabel(b)}.`, `Overlaps ${qaLabel(b)}.`), hit);
    }
  }

  el.querySelectorAll('[data-icon] > svg').forEach(svg => {
    const rect = svg.getBoundingClientRect();
    if (!visible(svg.parentElement) || rect.width < 1) return;
    const size = rect.width / sx;
    if (size < 14 || size > 280) add('icon', 'warning', svg.parentElement, T(`Ungewöhnliche Icon-Größe (${Math.round(size)} px).`, `Unusual icon size (${Math.round(size)} px).`), rect);
  });

  if (fit < 1) add('shrunk', 'info', null, T(`Texte automatisch auf ${Math.round(fit * 100)} % verkleinert – kürzen empfohlen.`, `Texts automatically reduced to ${Math.round(fit * 100)} % – shorten recommended.`));

  // Brand frame: big opaque surfaces only in stage colours or brand blue; paper only for product mock-ups, never the whole slide.
  const lightSlide = el.classList.contains('kn-mode-light');
  const palette = brandPalette(lightSlide);
  const slideArea = box.width * box.height;
  for (const node of [el, ...el.querySelectorAll('*')]) {
    const rect = node.getBoundingClientRect();
    const share = (Math.max(0, Math.min(rect.right, box.right) - Math.max(rect.left, box.left)) * Math.max(0, Math.min(rect.bottom, box.bottom) - Math.max(rect.top, box.top))) / slideArea;
    if (share < 0.45 || !visible(node, true)) continue;
    // Only painted SVG shapes count – the svg/g wrappers of lines and connectors inherit the default black fill without painting it.
    if (node instanceof SVGElement && !/^(rect|circle|ellipse|polygon|path)$/.test(node.localName)) continue;
    const style = getComputedStyle(node);
    const colors = node instanceof SVGElement ? [style.fill] : [style.backgroundColor, ...(style.backgroundImage.match(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g) || [])];
    const off = colors.map(rgbaOf).find(c => c && c.a >= 0.6 && !palette.some(p => (!p.paper || share < 0.85) && Math.hypot(p.r - c.r, p.g - c.g, p.b - c.b) <= 26));
    if (off) {
      const color = `rgb(${off.r}, ${off.g}, ${off.b})`;
      add('brand', 'error', node, lightSlide ? T(`Große Fläche in ${color} – nicht im Markenlook. Die Folie liegt auf der hellen Bühne; eigene Flächen mit var(--kn-surface), var(--kn-glass) oder Verläufen aus den Akzenttönen.`, `Large surface in ${color} – not in the brand look. The slide sits on the light stage; use var(--kn-surface), var(--kn-glass) or gradients of the accent tones for own surfaces.`) : T(`Große Fläche in ${color} – nicht im Markenlook. Die Folie liegt auf der dunklen Bühne; eigene Flächen mit var(--kn-surface), var(--kn-glass) oder Verläufen aus den Akzenttönen.`, `Large surface in ${color} – not in the brand look. Slides sit on the dark stage; use var(--kn-surface), var(--kn-glass) or gradients of the accent tones for own surfaces.`), rect);
      break;
    }
  }
  qaHost.innerHTML = '';
  return findings;
}

const rgbaOf = text => {
  const m = String(text || '').match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+)(%?))?/);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] === undefined ? 1 : m[5] ? m[4] / 100 : +m[4] };
  // color-mix() of brand tokens computes to color(srgb r g b / a) with channels from 0 to 1.
  const c = String(text || '').match(/color\(srgb\s+([\d.e-]+)\s+([\d.e-]+)\s+([\d.e-]+)(?:\s*\/\s*([\d.e-]+))?\)/);
  return c ? { r: c[1] * 255, g: c[2] * 255, b: c[3] * 255, a: c[4] === undefined ? 1 : +c[4] } : null;
};

const BRAND_PALETTE = {};
/** Stage, surface and brand-blue tokens as RGB per mode, read from the CSS so tokens.css stays the only source. */
function brandPalette(light = false) {
  const key = light ? 'light' : 'dark';
  if (BRAND_PALETTE[key]) return BRAND_PALETTE[key];
  const probe = document.createElement('i');
  probe.className = light ? 'kn-mode-light' : 'kn-mode-dark';
  qaHost.appendChild(probe);
  BRAND_PALETTE[key] = ['bg', 'bg-top', 'bg-bottom', 'surface', 'surface-code', 'surface-panel', 'brand', 'blue', 'blue-hover', 'accent', 'accent-strong', 'chart-5', 'paper', 'paper-bar'].map(name => {
    probe.style.color = `var(--kn-${name})`;
    return { ...rgbaOf(getComputedStyle(probe).color), paper: name.startsWith('paper') };
  });
  probe.remove();
  return BRAND_PALETTE[key];
}

function analyzeDeck() {
  const findings = [];
  DECK.slides.forEach((_, index) => {
    try {
      findings.push(...analyzeSlide(index));
    } catch (error) {
      findings.push({ slide: index + 1, slide_id: DECK.slides[index].id || null, type: 'render', severity: 'error', element: '', key: null, rect: null, message: String(error && error.message) });
    }
  });
  return findings;
}

function markRect(rect) {
  UI.viewport.querySelectorAll('.kn-qa-mark').forEach(node => node.remove());
  if (!rect) return;
  const mark = document.createElement('div');
  mark.className = 'kn-qa-mark';
  mark.setAttribute('data-ui', '');
  Object.assign(mark.style, { left: `${rect.x - 8}px`, top: `${rect.y - 8}px`, width: `${rect.w + 16}px`, height: `${rect.h + 16}px` });
  UI.viewport.appendChild(mark);
  setTimeout(() => mark.remove(), 4200);
}

function openLayoutCheck() {
  commitActiveEdit();
  const findings = analyzeDeck();
  const severityName = { error: T('Fehler', 'Error'), warning: T('Hinweis', 'Warning'), info: T('Info', 'Info') };
  const rows = findings
    .map((item, i) => `<button type="button" class="kn-qa-row is-${item.severity}" data-qa="${i}"><b>${esc(L('p.slide'))} ${item.slide}</b><em>${esc(severityName[item.severity])}</em><span>${esc(item.message)}${item.element ? ` <small>${esc(item.element)}</small>` : ''}</span></button>`)
    .join('');
  const errors = findings.filter(item => item.severity === 'error').length;
  const modal = openModal(`<div class="kn-qa"><header class="kn-modal-head"><div><strong>${esc(L('t.check'))}</strong><span>${findings.length ? esc(T(`${errors} Fehler · ${findings.length - errors} Hinweise`, `${errors} errors · ${findings.length - errors} notes`)) : esc(T('Keine Probleme gefunden.', 'No problems found.'))}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header><div class="kn-qa-list kn-scroll">${rows || `<p class="kn-qa-ok">${icon('checkCircle')}${esc(T('Alles sitzt: nichts abgeschnitten, nichts überlagert.', 'All good: nothing clipped, nothing overlapping.'))}</p>`}</div></div>`, 'is-wide');
  modal.addEventListener('click', event => {
    const row = event.target.closest('[data-qa]');
    if (!row) return;
    const item = findings[Number(row.dataset.qa)];
    closeModal();
    show(item.slide - 1, 0, false);
    markRect(item.rect);
  });
}

