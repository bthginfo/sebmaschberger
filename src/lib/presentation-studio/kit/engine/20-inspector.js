/* Inspector (advanced edit mode): style and animation of the selected element, animation overview of the slide. */
const T = (de, en) => (UI_LANG === 'en' ? en : de);
const INSP = { sig: '', preview: 0 };
const FX = ['up', 'down', 'left', 'right', 'fade', 'pop', 'grow', 'zoom', 'wipe', 'draw', 'none'];
const FX_NAMES = { up: ['Von unten', 'Rise'], down: ['Von oben', 'Drop'], left: ['Von links', 'From left'], right: ['Von rechts', 'From right'], fade: ['Einblenden', 'Fade'], pop: ['Aufploppen', 'Pop'], grow: ['Wachsen', 'Grow'], zoom: ['Zoom', 'Zoom'], wipe: ['Wischen', 'Wipe'], draw: ['Zeichnen (Linien)', 'Draw (lines)'], none: ['Ohne Effekt', 'No effect'] };
const SPEEDS = [
  ['0.6', ['Schnell', 'Fast']],
  ['1', ['Normal', 'Normal']],
  ['1.6', ['Langsam', 'Slow']],
  ['2.4', ['Sehr langsam', 'Very slow']],
];
const FILLS = [
  ['var(--kn-blue)', 'Aktion', 'Action'],
  ['var(--kn-brand)', 'Markenfarbe', 'Brand colour'],
  ['var(--kn-accent-strong)', 'Akzent kräftig', 'Strong accent'],
  ['var(--kn-accent)', 'Akzent', 'Accent'],
  ['var(--kn-accent-pale)', 'Akzent hell', 'Pale accent'],
  ['var(--kn-teal)', 'Info', 'Info'],
  ['var(--kn-green)', 'Grün', 'Green'],
  ['var(--kn-amber)', 'Amber', 'Amber'],
  ['var(--kn-red)', 'Rot', 'Red'],
  ['#ffffff', 'Weiß', 'White'],
  ['var(--kn-surface)', 'Fläche', 'Surface'],
  ['rgba(255,255,255,0.08)', 'Glas', 'Glass'],
  ['transparent', 'Keine', 'None'],
];
const TEXT_COLORS = [
  ['#ffffff', 'Weiß', 'White'],
  ['var(--kn-soft)', 'Sanft', 'Soft'],
  ['var(--kn-muted)', 'Gedimmt', 'Muted'],
  ['var(--kn-accent)', 'Akzent', 'Accent'],
  ['var(--kn-accent-pale)', 'Akzent hell', 'Pale accent'],
  ['var(--kn-blue)', 'Aktion', 'Action'],
  ['var(--kn-amber)', 'Amber', 'Amber'],
  ['var(--kn-green)', 'Grün', 'Green'],
  ['var(--kn-red)', 'Rot', 'Red'],
  ['var(--kn-bg)', 'Dunkel', 'Dark'],
];

/* Animation overrides for elements of standard layouts: "key = at fx delay speed until" ("-" = none). */
function parseAnims(text) {
  const map = new Map();
  for (const line of String(text || '').split('\n')) {
    const match = line.match(/^\s*(\S+)\s*=\s*(.+?)\s*$/);
    if (!match) continue;
    const [at = '-', fx = 'up', d = '0', t = '1', until = '-'] = match[2].split(/\s+/);
    map.set(match[1], { at: at === '-' ? null : Number(at), fx: FX.includes(fx) ? fx : 'up', d: Number(d) || 0, t: Number(t) || 1, until: until === '-' ? null : Number(until) });
  }
  return map;
}

function writeAnims(slide, map) {
  const lines = [...map].map(([key, a]) => `${key} = ${a.at === null ? '-' : a.at} ${a.fx} ${Math.round(a.d)} ${a.t} ${a.until === null ? '-' : a.until}`);
  if (lines.length) slide.anim = lines.join('\n');
  else delete slide.anim;
}

function setAnimAttrs(node, a) {
  if (a.at === null) {
    ['data-at', 'data-fx', 'data-until'].forEach(name => node.removeAttribute(name));
    node.style.removeProperty('--d');
    node.style.removeProperty('--t');
    return;
  }
  node.setAttribute('data-at', String(a.at));
  node.setAttribute('data-fx', a.fx);
  if (a.d) node.style.setProperty('--d', `${Math.round(a.d)}ms`);
  else node.style.removeProperty('--d');
  if (a.t && a.t !== 1) node.style.setProperty('--t', String(a.t));
  else node.style.removeProperty('--t');
  if (a.until !== null && a.until > a.at) node.setAttribute('data-until', String(a.until));
  else node.removeAttribute('data-until');
}

/** Applies stored overrides; returns true when anything was applied (builds must then be recounted). */
function applyAnims(el, slide) {
  if (!slide.anim) return false;
  for (const [key, a] of parseAnims(slide.anim)) {
    const node = tweakNode(el, key);
    if (node) setAnimAttrs(node, a);
  }
  return true;
}

function countBuilds(el, slide) {
  let builds = Math.max(1, Math.min(Number(slide.builds) || 0, 30));
  el.querySelectorAll('[data-at]').forEach(node => (builds = Math.max(builds, Number(node.dataset.at) + 1)));
  el.querySelectorAll('[data-until]').forEach(node => (builds = Math.max(builds, Number(node.dataset.until) + 1)));
  return builds;
}

function animOf(node) {
  if (!node.hasAttribute('data-at')) return { at: null, fx: 'up', d: 0, t: 1, until: null };
  return {
    at: Number(node.dataset.at) || 0,
    fx: node.dataset.fx || 'up',
    d: Number.parseFloat(node.style.getPropertyValue('--d')) || 0,
    t: Number.parseFloat(node.style.getPropertyValue('--t')) || 1,
    until: node.dataset.until !== undefined ? Number(node.dataset.until) : null,
  };
}

function commitAnim(node, a) {
  const key = selectionKey(node);
  if (!key) return;
  if (key.startsWith('e:')) {
    commitStyle(node, el => setAnimAttrs(el, a));
    return;
  }
  const slide = DECK.slides[S.index];
  pushUndo();
  const map = parseAnims(slide.anim);
  map.set(key.slice(2), a);
  writeAnims(slide, map);
  ADV.selKey = key;
  markDirty();
  show(S.index, 0, false);
}

/** Plays the slide's builds in place while editing. */
function previewAnimation() {
  const el = currentEl();
  if (!el) return;
  clearTimeout(INSP.preview);
  UI.canvas.classList.remove('kn-static');
  UI.root.classList.add('is-previewing');
  applyBuild(el, -1);
  let build = 0;
  const finish = () => {
    UI.root.classList.remove('is-previewing');
    UI.canvas.classList.add('kn-static');
    applyBuild(el, S.builds - 1);
  };
  const step = () => {
    applyBuild(el, build);
    countUp(el);
    build += 1;
    INSP.preview = setTimeout(build < S.builds ? step : finish, build < S.builds ? 1200 : 1600);
  };
  requestAnimationFrame(() => requestAnimationFrame(step));
}

/* Panel ------------------------------------------------------------------------------------------ */
const swatches = (name, list, current) =>
  `<div class="kn-swatches" data-swatch="${name}">${list.map(([value, de, en]) => `<button type="button" data-v="${esc(value)}" title="${esc(T(de, en))}" class="${value === current ? 'is-on' : ''}${value === 'transparent' ? ' is-none' : ''}" style="--c:${value}"></button>`).join('')}<label class="kn-swatch-custom" title="${esc(T('Eigene Farbe', 'Custom colour'))}"><input type="color" data-color="${name}"></label></div>`;
const field = (label, control) => `<label class="kn-insp-field"><span>${esc(label)}</span>${control}</label>`;
const numberInput = (name, value, min, max, step = 1) => `<input type="number" data-prop="${name}" value="${esc(value)}" min="${min}" max="${max}" step="${step}">`;
const options = (list, current) => list.map(([value, label]) => `<option value="${esc(value)}"${String(value) === String(current) ? ' selected' : ''}>${esc(label)}</option>`).join('');

function inspectorStyle(node) {
  const connButtons = geo => `<div class="kn-insp-row is-buttons"><button type="button" data-conn="straight">${icon('remove')}${esc(T('Begradigen', 'Straighten'))}</button><button type="button" data-conn="flip">${icon('loop')}${esc(T('Umdrehen', 'Reverse'))}</button>${geo ? `<button type="button" data-conn="reset">${icon('replay')}${esc(T('Zurücksetzen', 'Reset'))}</button>` : ''}</div>`;
  if (node.matches('svg[data-geo]')) return `<p class="kn-insp-note">${esc(T('Start, Ende und Biegung an den Punkten ziehen. Shift: gerade ausrichten.', 'Drag the start, end and bend handles. Shift: keep it straight.'))}</p>${connButtons(true)}`;
  if (!selectionKey(node)?.startsWith('e:')) return `<p class="kn-insp-note">${esc(T('Position und Größe: ziehen oder Pfeiltasten. Stil ist bei freien Elementen und eigenen Szenen einstellbar.', 'Position and size: drag or use arrow keys. Styling is available for free elements and custom scenes.'))}</p>`;
  const layer = isLayerNode(node);
  const style = node.style;
  const v = name => style.getPropertyValue(name).trim();
  const parts = [];
  if (layer && node.matches(SIZE_WH + ', ' + SIZE_W)) {
    parts.push(`<div class="kn-insp-row">${field(T('Breite', 'Width'), numberInput('width', Math.round(node.offsetWidth), 10, 1920))}${node.matches(SIZE_WH) ? field(T('Höhe', 'Height'), numberInput('height', Math.round(node.offsetHeight), 4, 1080)) : ''}</div>`);
  }
  if (!node.matches('svg.kn-conn')) parts.push(`<div class="kn-insp-row">${field(T('Drehung °', 'Rotation °'), numberInput('rotate', Number.parseFloat(style.rotate) || 0, -360, 360, 1))}${field(T('Deckkraft %', 'Opacity %'), numberInput('opacity', Math.round((style.opacity === '' ? 1 : Number(style.opacity)) * 100), 0, 100, 5))}</div>`);
  if (node.matches('.kn-shape')) {
    const hasText = Boolean(node.querySelector(':scope > .kn-shape-text'));
    parts.push(`<h4>${esc(T('Füllung', 'Fill'))}</h4>${swatches('--fill', FILLS, v('--fill'))}`);
    parts.push(`<h4>${esc(T('Rahmen', 'Border'))}</h4>${swatches('--stroke', FILLS, v('--stroke'))}<div class="kn-insp-row">${field(T('Stärke px', 'Width px'), numberInput('--sw', Number.parseFloat(v('--sw')) || 0, 0, 24))}${node.dataset.shape === 'rounded' ? field(T('Ecken px', 'Corners px'), numberInput('--r', Number.parseFloat(v('--r')) || 28, 0, 200)) : ''}</div>`);
    parts.push(`<label class="kn-insp-toggle"><input type="checkbox" data-toggle="shape-text"${hasText ? ' checked' : ''}><span>${esc(T('Text in der Form', 'Text inside the shape'))}</span></label>`);
    if (hasText) parts.push(textControls(node, '--tc', '--fs', 28));
  } else if (node.matches('svg.kn-conn')) {
    const kinds = [['solid', T('Linie', 'Line')], ['dashed', T('Gestrichelt', 'Dashed')], ['dotted', T('Gepunktet', 'Dotted')]];
    const heads = [['end', T('Pfeil am Ende', 'Arrow at end')], ['start', T('Pfeil am Anfang', 'Arrow at start')], ['both', T('Beide Enden', 'Both ends')], ['none', T('Ohne Pfeil', 'No arrow')]];
    parts.push(`<p class="kn-insp-note">${esc(T('Start, Ende und Biegung an den Punkten ziehen.', 'Drag the start, end and bend handles.'))}</p><h4>${esc(T('Linie', 'Line'))}</h4><div class="kn-insp-row">${field(T('Art', 'Type'), `<select data-attr="data-line">${options(kinds, node.dataset.line || 'solid')}</select>`)}${field(T('Spitzen', 'Heads'), `<select data-attr="data-head">${options(heads, node.dataset.head || 'end')}</select>`)}</div>${swatches('--fill', FILLS, v('--fill'))}<div class="kn-insp-row">${field(T('Stärke px', 'Width px'), numberInput('--sw', Number.parseFloat(v('--sw')) || 4, 1, 24))}</div>${connButtons(false)}`);
  } else if (node.matches('.kn-line')) {
    const kinds = [['solid', T('Linie', 'Line')], ['dashed', T('Gestrichelt', 'Dashed')], ['dotted', T('Gepunktet', 'Dotted')], ['arrow', T('Pfeil', 'Arrow')], ['dasharrow', T('Gestrichelter Pfeil', 'Dashed arrow')], ['double', T('Doppelpfeil', 'Double arrow')]];
    parts.push(`<h4>${esc(T('Linie', 'Line'))}</h4>${field(T('Art', 'Type'), `<select data-attr="data-line">${options(kinds, node.dataset.line)}</select>`)}${swatches('--fill', FILLS, v('--fill'))}<div class="kn-insp-row">${field(T('Stärke px', 'Width px'), numberInput('--sw', Number.parseFloat(v('--sw')) || 4, 1, 24))}</div>`);
  } else if (node.matches('.kn-tbox')) {
    parts.push(textControls(node, '--tc', '--fs', 32));
  } else if (node.matches('.kn-spark-el')) {
    parts.push(`<h4>${esc(T('Farbe', 'Colour'))}</h4>${swatches('--fill', FILLS, v('--fill'))}`);
  }
  if (node.parentElement) parts.push(`<div class="kn-insp-row is-buttons"><button type="button" data-order="up">${icon('arrowUp')}${esc(T('Nach vorne', 'Bring forward'))}</button><button type="button" data-order="down">${icon('arrowDown')}${esc(T('Nach hinten', 'Send back'))}</button></div>`);
  return parts.join('');
}

function textControls(node, colorVar, sizeVar, fallback) {
  const v = name => node.style.getPropertyValue(name).trim();
  const weights = [['400', T('Normal', 'Regular')], ['500', T('Mittel', 'Medium')], ['700', T('Fett', 'Bold')]];
  const aligns = [['left', T('Links', 'Left')], ['center', T('Mitte', 'Centre')], ['right', T('Rechts', 'Right')]];
  const fallbackAlign = node.matches('.kn-shape') ? 'center' : 'left';
  return `<h4>${esc(T('Text', 'Text'))}</h4>${swatches(colorVar, TEXT_COLORS, v(colorVar))}<div class="kn-insp-row">${field(T('Größe px', 'Size px'), numberInput(sizeVar, Number.parseFloat(v(sizeVar)) || fallback, 10, 220))}${field(T('Gewicht', 'Weight'), `<select data-prop="--fw">${options(weights, v('--fw') || (node.matches('.kn-shape') ? '700' : '500'))}</select>`)}</div>${field(T('Ausrichtung', 'Alignment'), `<select data-prop="--ta">${options(aligns, v('--ta') || fallbackAlign)}</select>`)}`;
}

function inspectorAnim(node) {
  const a = animOf(node);
  const steps = [['-', T('Keine Animation', 'No animation')], ['0', T('Mit der Folie', 'With the slide')], ...Array.from({ length: 12 }, (_, i) => [String(i + 1), `${T('Klick', 'Click')} ${i + 1}`])];
  const untils = [['-', T('Nie', 'Never')], ...Array.from({ length: 12 }, (_, i) => [String(i + 1), `${T('Klick', 'Click')} ${i + 1}`])];
  const disabled = a.at === null ? ' disabled' : '';
  return `<h4>${icon('motion')}${esc(T('Animation', 'Animation'))}</h4>
  ${field(T('Erscheint', 'Appears'), `<select data-anim="at">${options(steps, a.at === null ? '-' : a.at)}</select>`)}
  <div class="kn-insp-row">${field(T('Effekt', 'Effect'), `<select data-anim="fx"${disabled}>${options(FX.map(fx => [fx, T(...FX_NAMES[fx])]), a.fx)}</select>`)}${field(T('Tempo', 'Speed'), `<select data-anim="t"${disabled}>${options(SPEEDS.map(([value, names]) => [value, T(...names)]), String(a.t))}</select>`)}</div>
  <div class="kn-insp-row">${field(T('Verzögerung ms', 'Delay ms'), `<input type="number" data-anim="d" value="${Math.round(a.d)}" min="0" max="10000" step="100"${disabled}>`)}${field(T('Ausblenden bei', 'Hide at'), `<select data-anim="until"${disabled}>${options(untils, a.until === null ? '-' : a.until)}</select>`)}</div>`;
}

function inspectorSlideList() {
  const el = currentEl();
  if (!el) return '';
  const rows = Array.from(el.querySelectorAll('[data-at]'))
    .map((node, order) => ({ node, order, key: selectionKey(node), at: Number(node.dataset.at) || 0 }))
    .filter(row => row.key && !row.node.closest('[data-ui]'))
    .sort((a, b) => a.at - b.at || a.order - b.order)
    .slice(0, 40);
  INSP.rows = rows.map(row => row.key);
  const list = rows.map((row, i) => `<button type="button" class="kn-insp-anim" data-row="${i}"><b>${row.at === 0 ? T('Start', 'Start') : `${T('Klick', 'Click')} ${row.at}`}</b><span>${esc(selectionLabel(row.node))}</span><em>${esc(T(...(FX_NAMES[row.node.dataset.fx || 'up'] || FX_NAMES.up)))}</em></button>`).join('');
  return `<h4>${icon('motion')}${esc(T('Animationen dieser Folie', 'Animations on this slide'))}</h4><div class="kn-insp-list">${list || `<p class="kn-insp-note">${esc(T('Keine Animationen.', 'No animations.'))}</p>`}</div><p class="kn-insp-note">${esc(T('Element anklicken, um Stil und Animation zu ändern.', 'Click an element to change its style and animation.'))}</p>`;
}

function renderInspector() {
  const panel = $('.kn-insp');
  if (!panel) return;
  const visible = isAdvanced();
  panel.hidden = !visible;
  if (!visible) return;
  if (multiActive()) {
    const sigMulti = `multi|${S.index}|${ADV.multiKeys.join(',')}|${SERVER.version || 0}`;
    if (sigMulti === INSP.sig && panel.firstChild) return;
    INSP.sig = sigMulti;
    INSP.node = null;
    panel.innerHTML = `<header><strong>${esc(L('sel.count', { n: ADV.multi.length }))}</strong></header><div class="kn-insp-body kn-scroll"><p class="kn-insp-note">${esc(T('Zusammen verschieben: ziehen oder Pfeiltasten. Shift+Klick nimmt Elemente dazu oder weg, ein Rahmen mit der Maus (auf freier Fläche oder mit gedrückter Alt-Taste) wählt viele auf einmal.', 'Move together: drag or use the arrow keys. Shift+click adds or removes elements, dragging a frame (on empty space or with Alt held) selects many at once.'))}</p><div class="kn-insp-row is-buttons">${canGroup() ? `<button type="button" data-multi="group">${icon('layers')}${esc(T('Gruppieren', 'Group'))}</button>` : ''}<button type="button" data-multi="delete">${icon('delete')}${esc(T('Löschen', 'Delete'))}</button></div></div>`;
    return;
  }
  const node = ADV.sel && ADV.sel.isConnected ? ADV.sel : null;
  const sig = `${S.index}|${ADV.selKey || ''}|${SERVER.version || 0}|${HISTORY.past.length}|${DECK.slides[S.index]?._uid}`;
  if (sig === INSP.sig && node === INSP.node && panel.firstChild) return;
  INSP.sig = sig;
  INSP.node = node;
  const head = node ? esc(selectionLabel(node)) : `${esc(L('p.slide'))} ${S.index + 1}`;
  const iconNode = node && (iconTargetOf(node) || node.querySelector('[data-icon-path], [data-icon][data-e]'));
  const iconButton = iconNode ? `<div class="kn-insp-row is-buttons"><button type="button" data-insp="icon">${icon('palette')}${esc(T('Icon tauschen', 'Swap icon'))}</button></div>` : '';
  const groupButton = node && node.classList.contains('kn-group') ? `<p class="kn-insp-note">${esc(T('Doppelklick wählt ein Element in der Gruppe.', 'Double-click selects an element inside the group.'))}</p><div class="kn-insp-row is-buttons"><button type="button" data-group="ungroup">${icon('apps')}${esc(T('Gruppierung aufheben', 'Ungroup'))}</button></div>` : '';
  INSP.icon = iconNode;
  panel.innerHTML = `<header><strong>${head}</strong><button type="button" data-insp="preview" title="${esc(T('Animation abspielen', 'Play animation'))}">${icon('play')}${esc(T('Vorschau', 'Preview'))}</button></header><div class="kn-insp-body kn-scroll">${node ? groupButton + iconButton + inspectorStyle(node) + inspectorAnim(node) : inspectorSlideList()}</div>`;
}

function liveStyle(node, prop, value) {
  if (prop === 'width' || prop === 'height') node.style[prop] = `${value}px`;
  else if (prop === 'rotate') node.style.rotate = Number(value) ? `${value}deg` : '';
  else if (prop === 'opacity') node.style.opacity = Number(value) >= 100 ? '' : String(Number(value) / 100);
  else if (prop === '--sw' || prop === '--fs' || prop === '--r') node.style.setProperty(prop, `${value}px`);
  else node.style.setProperty(prop, value);
}

function setupInspector(panel) {
  panel.addEventListener('mousedown', event => event.stopPropagation());
  panel.addEventListener('click', event => {
    const node = ADV.sel && ADV.sel.isConnected ? ADV.sel : null;
    const row = event.target.closest('[data-row]');
    const swatch = event.target.closest('[data-swatch] button');
    const order = event.target.closest('[data-order]');
    if (event.target.closest('[data-insp="preview"]')) previewAnimation();
    else if (event.target.closest('[data-insp="icon"]') && INSP.icon) pickIcon(INSP.icon);
    else if (event.target.closest('[data-conn]') && node) connectorCommand(node, event.target.closest('[data-conn]').dataset.conn);
    else if (event.target.closest('[data-multi="group"]')) groupSelection();
    else if (event.target.closest('[data-multi="delete"]')) deleteMulti();
    else if (event.target.closest('[data-group="ungroup"]')) ungroupSelection();
    else if (row) {
      const target = nodeForKey(INSP.rows[Number(row.dataset.row)]);
      if (target) selectNode(target);
    } else if (swatch && node) {
      const prop = swatch.closest('[data-swatch]').dataset.swatch;
      commitStyle(node, el => el.style.setProperty(prop, swatch.dataset.v));
    } else if (order && node) {
      commitStyle(node, el => {
        if (order.dataset.order === 'up' && el.nextElementSibling) el.nextElementSibling.after(el);
        if (order.dataset.order === 'down' && el.previousElementSibling) el.previousElementSibling.before(el);
      });
    }
  });
  panel.addEventListener('input', event => {
    const node = ADV.sel;
    const input = event.target;
    if (!node || !input.dataset.prop || input.type !== 'number') return;
    liveStyle(node, input.dataset.prop, input.value);
    drawSelection();
  });
  panel.addEventListener('change', event => {
    const node = ADV.sel && ADV.sel.isConnected ? ADV.sel : null;
    const input = event.target;
    if (!node) return;
    if (input.dataset.prop) commitStyle(node, el => liveStyle(el, input.dataset.prop, input.value));
    else if (input.dataset.attr) commitStyle(node, el => el.setAttribute(input.dataset.attr, input.value));
    else if (input.dataset.color) commitStyle(node, el => el.style.setProperty(input.dataset.color, input.value));
    else if (input.dataset.toggle === 'shape-text') {
      commitStyle(node, el => {
        const text = el.querySelector(':scope > .kn-shape-text');
        if (text) text.remove();
        else el.insertAdjacentHTML('beforeend', `<div class="kn-shape-text">${esc(T('Text', 'Text'))}</div>`);
      });
    } else if (input.dataset.anim) {
      const a = animOf(node);
      const value = input.value;
      if (input.dataset.anim === 'at') a.at = value === '-' ? null : Number(value);
      if (input.dataset.anim === 'fx') a.fx = value;
      if (input.dataset.anim === 't') a.t = Number(value);
      if (input.dataset.anim === 'd') a.d = Math.max(0, Number(value) || 0);
      if (input.dataset.anim === 'until') a.until = value === '-' ? null : Number(value);
      commitAnim(node, a);
    }
  });
}

