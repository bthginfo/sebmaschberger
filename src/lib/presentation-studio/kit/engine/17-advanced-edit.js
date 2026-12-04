/* Advanced edit mode: select, move, scale, hide/delete and duplicate elements on a slide. */
const ADV = { mode: 'simple', sel: null, selKey: null, drag: null, multi: [], multiKeys: [] };
const SELECTABLE = '[data-item], [data-img], [data-list], [data-el], [data-f], [data-e]';

try {
  ADV.mode = STORE.getItem('kn-edit-mode') === 'advanced' ? 'advanced' : 'simple';
} catch {
  ADV.mode = 'simple';
}

const isAdvanced = () => S.edit && ADV.mode === 'advanced';

function setEditMode(mode) {
  ADV.mode = mode === 'advanced' ? 'advanced' : 'simple';
  try {
    STORE.setItem('kn-edit-mode', ADV.mode);
  } catch {
    /* private mode */
  }
  commitActiveEdit();
  clearSelection();
  UI.root.classList.toggle('is-advanced', ADV.mode === 'advanced');
  show(S.index, 0, false);
}

/* Tweaks: moves, scale and hiding for elements of standard layouts, stored as "key = dx dy [scale]" or "key = hide". */
function parseTweaks(text) {
  const map = new Map();
  for (const line of String(text || '').split('\n')) {
    const match = line.match(/^\s*(\S+)\s*=\s*(.+?)\s*$/);
    if (!match) continue;
    if (/^hide$/i.test(match[2])) {
      map.set(match[1], { hide: true });
      continue;
    }
    const [x = 0, y = 0, s = 1] = match[2].split(/\s+/).map(Number);
    if ([x, y, s].every(Number.isFinite)) map.set(match[1], { x, y, s });
  }
  return map;
}

function writeTweaks(slide, map) {
  const lines = [];
  for (const [key, t] of map) {
    if (t.hide) lines.push(`${key} = hide`);
    else if (t.x || t.y || (t.s && t.s !== 1)) lines.push(`${key} = ${Math.round(t.x)} ${Math.round(t.y)}${t.s && t.s !== 1 ? ` ${t.s.toFixed(3)}` : ''}`);
  }
  if (lines.length) slide.tweaks = lines.join('\n');
  else delete slide.tweaks;
}

/** Re-keys item tweaks after an item was removed (delta -1) or inserted (delta +1) at index. */
function shiftTweaks(slide, list, index, delta) {
  if (!slide.tweaks) return;
  const next = new Map();
  for (const [key, value] of parseTweaks(slide.tweaks)) {
    const match = key.match(new RegExp(`^${list}\\.(\\d+)(\\..*)?$`));
    if (!match) {
      next.set(key, value);
      continue;
    }
    const i = Number(match[1]);
    if (delta < 0 && i === index) continue;
    const moved = i > index || (delta > 0 && i === index) ? i + delta : i;
    next.set(`${list}.${moved}${match[2] || ''}`, value);
  }
  writeTweaks(slide, next);
}

function tweakNode(root, key) {
  const value = CSS.escape(key);
  return root.querySelector(`[data-item="${value}"], [data-img="${value}"], [data-list="${value}"], [data-el="${value}"], [data-f="${value}"]`);
}

function setMoveStyle(node, x, y, s) {
  if (!x && !y && (!s || s === 1)) {
    ['--mx', '--my', '--ms'].forEach(name => node.style.removeProperty(name));
    node.removeAttribute('data-mv');
    if (!node.getAttribute('style')) node.removeAttribute('style');
    return;
  }
  node.style.setProperty('--mx', `${Math.round(x)}px`);
  node.style.setProperty('--my', `${Math.round(y)}px`);
  if (s && s !== 1) node.style.setProperty('--ms', s.toFixed(3));
  else node.style.removeProperty('--ms');
  node.setAttribute('data-mv', '');
}

function applyTweaks(el, slide) {
  if (!slide.tweaks) return;
  for (const [key, t] of parseTweaks(slide.tweaks)) {
    const node = tweakNode(el, key);
    if (!node) continue;
    if (t.hide) node.setAttribute('data-hidden', '');
    else setMoveStyle(node, t.x, t.y, t.s);
  }
}

/* Selection ------------------------------------------------------------------------------------ */
const SCENES = '.L-custom-stage, .kn-layer';

function selectionKey(node) {
  if (!node) return null;
  if (node.dataset.e !== undefined && node.closest(SCENES)) return `e:${node.dataset.e}`;
  const key = node.dataset.item ?? node.dataset.img ?? node.dataset.list ?? node.dataset.el ?? node.dataset.f;
  return key === undefined ? null : `t:${key}`;
}

function nodeForKey(key) {
  const slide = currentEl();
  if (!slide || !key) return null;
  if (key.startsWith('e:')) return slide.querySelector(`:is(${SCENES}) [data-e="${CSS.escape(key.slice(2))}"]`);
  return tweakNode(slide, key.slice(2));
}

const isLayerNode = node => Boolean(node && node.parentElement && (node.parentElement.classList.contains('kn-layer') || node.parentElement.classList.contains('kn-group')));
const SIZE_WH = '.kn-shape, .kn-media, .kn-browser, .kn-phone, .kn-spark-el, .kn-glow-el, .kn-dotgrid, .kn-ring, .kn-venn, .kn-stairs';
const SIZE_W = '.kn-tbox, .kn-line, .kn-card, .kn-mtable, .kn-checklist, .kn-list, .kn-flow, .kn-bars, .kn-pbar-row, .kn-node-label, .kn-person-row, .kn-code, .kn-prow, .kn-check, .kn-vs-side, .kn-quotecard, .kn-tree-node, .kn-igrid-tile, .kn-milestone';

function selectableAt(target) {
  const slide = currentEl();
  if (!slide || !target || !slide.contains(target) || target.closest('[data-ui]')) return null;
  const node = target.closest(SELECTABLE);
  return node && node !== slide && node.parentElement !== slide ? node : null;
}

function parentSelectable(node) {
  const slide = currentEl();
  for (let parent = node.parentElement; parent && parent !== slide; parent = parent.parentElement) {
    if (parent.parentElement !== slide && parent.matches(SELECTABLE) && selectionKey(parent)) return parent;
  }
  return null;
}

function moveOf(node) {
  const style = node.style;
  return { x: Number.parseFloat(style.getPropertyValue('--mx')) || 0, y: Number.parseFloat(style.getPropertyValue('--my')) || 0, s: Number.parseFloat(style.getPropertyValue('--ms')) || 1 };
}

function selectNode(node) {
  ADV.multi = [];
  ADV.multiKeys = [];
  ADV.sel = node;
  ADV.selKey = selectionKey(node);
  ADV.selIndex = S.index;
  drawSelection();
  studioSync();
}

function clearSelection() {
  ADV.sel = null;
  ADV.selKey = null;
  ADV.multi = [];
  ADV.multiKeys = [];
  UI.canvas?.querySelectorAll('.kn-sel').forEach(box => box.remove());
  clearAnchors();
  studioSync();
}

function restoreSelection() {
  if (!isAdvanced() || !ADV.selKey) return;
  if (ADV.multiKeys.length > 1 && ADV.selIndex === S.index) {
    const nodes = ADV.multiKeys.map(nodeForKey).filter(Boolean);
    if (nodes.length > 1) {
      ADV.multi = nodes;
      ADV.sel = nodes[nodes.length - 1];
      drawSelection();
      studioSync();
      return;
    }
  }
  const node = ADV.selIndex === S.index ? nodeForKey(ADV.selKey) : null;
  if (node) {
    ADV.multi = [];
    ADV.sel = node;
    drawSelection();
    studioSync();
  } else clearSelection();
}

function selectionLabel(node) {
  const key = selectionKey(node) || '';
  const path = key.slice(2);
  const names = UI_LANG === 'en'
    ? { title: 'Title', subtitle: 'Second line', eyebrow: 'Eyebrow', lead: 'Lead', heading: 'Heading', visual: 'Visual', image: 'Image', items: 'List' }
    : { title: 'Titel', subtitle: 'Zweite Zeile', eyebrow: 'Eyebrow', lead: 'Lead', heading: 'Überschrift', visual: 'Visual', image: 'Bild', items: 'Liste' };
  if (key.startsWith('e:')) {
    if (node.dataset.name) return node.dataset.name;
    const cls = Array.from(node.classList).find(name => !name.startsWith('is-'));
    return `${node.tagName.toLowerCase()}${cls ? `.${cls}` : ''}`;
  }
  const item = path.match(/^(\w+)\.(\d+)(?:\.(\w+))?$/);
  if (item) return `${UI_LANG === 'en' ? 'Item' : 'Element'} ${Number(item[2]) + 1}${item[3] ? ` · ${names[item[3]] || item[3]}` : ''}`;
  return names[path] || path;
}

function drawSelection() {
  UI.canvas.querySelectorAll('.kn-sel').forEach(box => box.remove());
  clearAnchors();
  if (multiActive()) {
    drawMultiBoxes();
    return;
  }
  const node = ADV.sel;
  if (!node || !node.isConnected) return;
  const canvas = UI.canvas.getBoundingClientRect();
  const geo = geoNodeOf(node);
  const rect = rectOf(node);
  const scale = UI.scale || 1;
  const box = document.createElement('div');
  box.className = `kn-sel${geo ? ' is-conn' : ''}`;
  box.setAttribute('data-ui', '');
  box.style.left = `${(rect.left - canvas.left) / scale}px`;
  box.style.top = `${(rect.top - canvas.top) / scale}px`;
  box.style.width = `${rect.width / scale}px`;
  box.style.height = `${rect.height / scale}px`;
  const rotate = isLayerNode(node) && !geo ? `<i class="kn-sel-rot" data-rot title="${esc(UI_LANG === 'en' ? 'Drag to rotate (Shift: 15° steps)' : 'Ziehen zum Drehen (Shift: 15°-Schritte)')}"></i>` : '';
  box.innerHTML = `<span class="kn-sel-label">${esc(selectionLabel(node))}</span><i class="kn-sel-handle" title="${esc(UI_LANG === 'en' ? 'Drag to resize' : 'Ziehen zum Skalieren')}"></i>${rotate}`;
  // Inside the viewport so the resize handle reaches the edit mouse handler.
  UI.viewport.appendChild(box);
  if (geo) drawAnchors(geo);
}

/* Pointer interaction --------------------------------------------------------------------------- */
function advMouseDown(event) {
  const target = event.target;
  const { clientX: x, clientY: y } = event;
  const anchor = target.closest('[data-anchor]');
  if (anchor && ADV.sel) {
    event.preventDefault();
    startAnchorDrag(ADV.sel, Number(anchor.dataset.anchor));
    return;
  }
  if (target.closest('[data-rot]') && ADV.sel) {
    startRotate(ADV.sel, event);
    return;
  }
  if (target.closest('.kn-sel-handle') && ADV.sel) {
    event.preventDefault();
    startDrag(ADV.sel, x, y, 'scale', true);
    return;
  }
  if (EDIT.el && EDIT.el.contains(target)) return;
  if (target.closest('[data-add]')) {
    event.preventDefault();
    const list = target.closest('[data-add]').dataset.add;
    commitActiveEdit();
    addItem(list);
    return;
  }
  if (event.detail >= 2) {
    event.preventDefault();
    // A double-click on the text itself edits it; elsewhere it goes one level deeper into the selection.
    const field = target.closest(TEXT_FIELDS);
    if (field && UI.viewport.contains(field) && onTextOf(field, x, y)) {
      clearSelection();
      startEdit(field, x, y);
      return;
    }
    const current = ADV.sel && ADV.sel.isConnected && !multiActive() ? ADV.sel : null;
    const deeper = current && drillDown(current, target);
    if (deeper) {
      selectNode(deeper);
      return;
    }
    const image = target.closest(MEDIA_SLOTS);
    if (image) pickImage(imageTargetOf(image));
    return;
  }
  const hadEdit = Boolean(EDIT.el);
  if (event.altKey && UI.viewport.contains(target)) {
    event.preventDefault();
    if (hadEdit) commitActiveEdit();
    if (!event.shiftKey) clearSelection();
    startMarquee(event);
    return;
  }
  const hit = selectableAt(target);
  if (!hit) {
    if (hadEdit) commitActiveEdit();
    if (!event.shiftKey) clearSelection();
    if (UI.viewport.contains(target) && !target.closest('[data-ui]')) {
      event.preventDefault();
      startMarquee(event);
    }
    return;
  }
  event.preventDefault();
  let node = hit;
  if (hadEdit) {
    const key = selectionKey(hit);
    commitActiveEdit();
    node = (key && nodeForKey(key)) || selectableAt(document.elementFromPoint(x, y));
    if (!node) return;
  }
  if (event.shiftKey || event.ctrlKey || event.metaKey) {
    toggleMulti(objectLevel(node));
    return;
  }
  if (multiActive() && ADV.multi.some(item => item === node || item.contains(node))) {
    startGroupDrag(x, y);
    return;
  }
  const current = ADV.sel && ADV.sel.isConnected ? ADV.sel : null;
  const clicked = target.closest(TEXT_FIELDS);
  ADV.hitField = clicked ? fieldSelector(clicked) : null;
  // A second click inside the selection keeps dragging it; a double-click goes one level deeper.
  if (!current || !current.contains(node) || multiActive()) selectNode(objectLevel(node));
  startDrag(ADV.sel, x, y, 'move', false);
}

/** True when the point is on the glyphs of a text field (not on the empty rest of its box). */
function onTextOf(field, x, y) {
  const range = document.createRange();
  range.selectNodeContents(field);
  const lines = [...range.getClientRects()].filter(r => r.width > 1);
  return !lines.length || lines.some(r => x >= r.left - 8 && x <= r.right + 8 && y >= r.top - 4 && y <= r.bottom + 4);
}

/** First click selects the outermost object (whole table, list, heading); double-clicks go deeper. */
function objectLevel(node) {
  if (node.dataset.e === undefined || !node.closest(SCENES)) {
    let top = node;
    for (let parent = parentSelectable(node); parent; parent = parentSelectable(parent)) {
      if (parent.dataset.e !== undefined && parent.closest(SCENES)) break;
      top = parent;
    }
    return top;
  }
  const stage = node.closest(SCENES);
  const chain = [];
  for (let current = node; current && current !== stage; current = current.parentElement) if (current.dataset.e !== undefined) chain.push(current);
  const top = chain[chain.length - 1];
  if (top && top.classList.contains('kn-group')) return top;
  // A scene wrapper holding several parts: select the part, not the whole scene.
  return chain.length > 1 && top.children.length > 2 ? chain[chain.length - 2] : top;
}

function startDrag(node, x, y, kind, again) {
  const start = moveOf(node);
  const rect = node.getBoundingClientRect();
  // Layer elements resize (width/height) instead of scaling, so text and strokes stay crisp.
  const resize = kind === 'scale' && isLayerNode(node) && node.matches(SIZE_WH + ', ' + SIZE_W);
  ADV.drag = { node, kind: resize ? 'size' : kind, x, y, start, again, moved: false, size: Math.max(rect.width, rect.height) / (UI.scale || 1), next: { ...start }, box: { w: node.offsetWidth, h: node.offsetHeight }, text: node.matches(SIZE_W) };
  window.addEventListener('mousemove', dragMove);
  window.addEventListener('mouseup', dragEnd, { once: true });
}

function dragMove(event) {
  const drag = ADV.drag;
  if (!drag) return;
  const scale = UI.scale || 1;
  let dx = (event.clientX - drag.x) / scale;
  let dy = (event.clientY - drag.y) / scale;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  drag.moved = true;
  drag.node.classList.add('is-dragging');
  if (drag.kind === 'size') {
    let w = Math.max(24, drag.box.w + dx);
    let h = Math.max(4, drag.box.h + dy);
    if (event.shiftKey && drag.box.h) h = Math.max(4, (w * drag.box.h) / drag.box.w);
    drag.next = { w: Math.round(w), h: Math.round(h) };
    drag.node.style.width = `${drag.next.w}px`;
    if (!drag.text) drag.node.style.height = `${drag.next.h}px`;
    drawSelection();
    return;
  }
  if (drag.kind === 'scale') {
    const s = clamp(drag.start.s * (1 + (dx + dy) / 2 / Math.max(drag.size, 40)), 0.2, 4);
    drag.next = { ...drag.start, s };
  } else {
    if (event.shiftKey) {
      if (Math.abs(dx) > Math.abs(dy)) dy = 0;
      else dx = 0;
    }
    drag.next = { ...drag.start, x: drag.start.x + dx, y: drag.start.y + dy };
  }
  setMoveStyle(drag.node, drag.next.x, drag.next.y, drag.next.s);
  drawSelection();
}

function dragEnd() {
  window.removeEventListener('mousemove', dragMove);
  const drag = ADV.drag;
  ADV.drag = null;
  if (!drag) return;
  drag.node.classList.remove('is-dragging');
  if (drag.moved && drag.kind === 'size') commitStyle(drag.node, el => {
    el.style.width = `${drag.next.w}px`;
    if (!drag.text) el.style.height = `${drag.next.h}px`;
  });
  else if (drag.moved) commitMove(drag.node, drag.next);
}

/* Changes ---------------------------------------------------------------------------------------- */
/** Applies a change to a scene/layer element in the deck (all language variants) and re-renders. */
function commitStyle(node, change, undo = true) {
  const key = selectionKey(node);
  if (!key || !key.startsWith('e:')) return false;
  if (undo) pushUndo();
  const done = patchCustom(DECK.slides[S.index], key.slice(2), change, 'data-e');
  ADV.selKey = key;
  markDirty();
  show(S.index, 0, false);
  return done;
}

function commitMove(node, move) {
  const slide = DECK.slides[S.index];
  const key = selectionKey(node);
  if (!key) return;
  pushUndo();
  if (key.startsWith('e:')) patchCustom(slide, key.slice(2), el => setMoveStyle(el, move.x, move.y, move.s), 'data-e');
  else {
    const map = parseTweaks(slide.tweaks);
    map.set(key.slice(2), { x: move.x, y: move.y, s: move.s });
    writeTweaks(slide, map);
  }
  ADV.selKey = key;
  markDirty();
  show(S.index, 0, false);
}

function nudgeSelection(dx, dy, ds = 1) {
  if (!ADV.sel) return;
  const move = moveOf(ADV.sel);
  commitMove(ADV.sel, { x: move.x + dx, y: move.y + dy, s: clamp(move.s * ds, 0.2, 4) });
}

function resetSelection() {
  if (!ADV.sel) return;
  commitMove(ADV.sel, { x: 0, y: 0, s: 1 });
}

function deleteSelection() {
  const node = ADV.sel;
  if (!node) return;
  const slide = DECK.slides[S.index];
  const key = selectionKey(node);
  pushUndo();
  if (key.startsWith('e:')) patchCustom(slide, key.slice(2), el => el.remove(), 'data-e');
  else if (node.dataset.item !== undefined) {
    const [list, index] = node.dataset.item.split('.');
    if (Array.isArray(slide[list])) {
      slide[list].splice(Number(index), 1);
      shiftTweaks(slide, list, Number(index), -1);
    }
  } else if (node.dataset.f !== undefined && node.dataset.img === undefined && node.dataset.el === undefined && node.dataset.list === undefined) clearField(slide, node.dataset.f);
  else {
    const map = parseTweaks(slide.tweaks);
    map.set(key.slice(2), { hide: true });
    writeTweaks(slide, map);
  }
  clearSelection();
  markDirty();
  show(S.index, 0, false);
}

function duplicateSelection() {
  const node = ADV.sel;
  if (!node) return;
  const slide = DECK.slides[S.index];
  const key = selectionKey(node);
  if (key.startsWith('e:')) {
    pushUndo();
    patchCustom(
      slide,
      key.slice(2),
      el => {
        const copy = el.cloneNode(true);
        const move = { x: Number.parseFloat(el.style.getPropertyValue('--mx')) || 0, y: Number.parseFloat(el.style.getPropertyValue('--my')) || 0, s: Number.parseFloat(el.style.getPropertyValue('--ms')) || 1 };
        setMoveStyle(copy, move.x + 30, move.y + 30, move.s);
        el.after(copy);
      },
      'data-e',
    );
  } else if (node.dataset.item !== undefined) {
    const [list, index] = node.dataset.item.split('.');
    if (!Array.isArray(slide[list])) return;
    pushUndo();
    slide[list].splice(Number(index) + 1, 0, JSON.parse(JSON.stringify(slide[list][Number(index)])));
    shiftTweaks(slide, list, Number(index) + 1, 1);
  } else return;
  markDirty();
  show(S.index, 0, false);
}

function selectParent() {
  const parent = ADV.sel && parentSelectable(ADV.sel);
  if (parent) selectNode(parent);
}

function unhideAll() {
  const slide = DECK.slides[S.index];
  const map = parseTweaks(slide.tweaks);
  let changed = false;
  for (const [key, t] of map) {
    if (t.hide) {
      map.delete(key);
      changed = true;
    }
  }
  if (!changed) return;
  pushUndo();
  writeTweaks(slide, map);
  markDirty();
  show(S.index, 0, false);
}

const hiddenCount = () => Array.from(parseTweaks(DECK.slides[S.index]?.tweaks).values()).filter(t => t.hide).length;

/** Keyboard for the selection; returns true when handled. */
function advKey(event) {
  if (!isAdvanced() || !ADV.sel || isTyping(event.target)) return false;
  const step = event.shiftKey ? 20 : 2;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'g') {
    event.preventDefault();
    if (event.shiftKey) ungroupSelection();
    else groupSelection();
    return true;
  }
  if (multiActive()) {
    const multiKeys = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (multiKeys[event.key] && !event.ctrlKey && !event.metaKey && !event.altKey) {
      event.preventDefault();
      nudgeMulti(...multiKeys[event.key]);
      return true;
    }
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault();
      deleteMulti();
      return true;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      clearSelection();
      return true;
    }
    return false;
  }
  const plain = !event.ctrlKey && !event.metaKey && !event.altKey;
  const opens = event.key === 'Enter' || event.key === 'F2';
  const hitField = ADV.hitField && ADV.sel.querySelector(ADV.hitField);
  const field = ADV.sel.matches(TEXT_FIELDS) ? ADV.sel : hitField || (opens ? ADV.sel.querySelector(TEXT_FIELDS) : null);
  if (field && plain && (opens || (event.key.length === 1 && event.key !== '+' && event.key !== '-'))) {
    // Typing on a selected text edits it, like in PowerPoint; the key itself lands in the text.
    if (opens) event.preventDefault();
    clearSelection();
    startEdit(field, 0, 0, opens ? 'all' : 'end');
    return true;
  }
  const keys = {
    ArrowLeft: () => nudgeSelection(-step, 0),
    ArrowRight: () => nudgeSelection(step, 0),
    ArrowUp: () => nudgeSelection(0, -step),
    ArrowDown: () => nudgeSelection(0, step),
    Delete: deleteSelection,
    Backspace: deleteSelection,
    Escape: clearSelection,
    '+': () => nudgeSelection(0, 0, 1.05),
    '-': () => nudgeSelection(0, 0, 1 / 1.05),
  };
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
    event.preventDefault();
    duplicateSelection();
    return true;
  }
  const action = keys[event.key];
  if (!action || event.ctrlKey || event.metaKey || event.altKey) return false;
  event.preventDefault();
  action();
  return true;
}

window.addEventListener('resize', () => {
  if (isAdvanced() && ADV.sel) requestAnimationFrame(drawSelection);
});

