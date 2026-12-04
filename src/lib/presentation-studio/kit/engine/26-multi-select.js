/* Multi-selection, marquee, group move and layer groups for the advanced edit mode. */
const multiActive = () => ADV.multi.length > 1;

/** Screen rect of a selectable: line bounds for connectors, union of children for groups. */
function rectOf(node) {
  if (geoNodeOf(node) && node.querySelector('.kn-conn-line')) return node.querySelector('.kn-conn-line').getBoundingClientRect();
  if (node.classList.contains('kn-group') && node.children.length) {
    const rects = Array.from(node.children).map(rectOf).filter(rect => rect.width || rect.height);
    if (!rects.length) return node.getBoundingClientRect();
    const left = Math.min(...rects.map(rect => rect.left));
    const top = Math.min(...rects.map(rect => rect.top));
    const right = Math.max(...rects.map(rect => rect.right));
    const bottom = Math.max(...rects.map(rect => rect.bottom));
    return { left, top, right, bottom, width: right - left, height: bottom - top };
  }
  return node.getBoundingClientRect();
}

/** One level below the current selection, towards the clicked element. */
function drillDown(current, target) {
  let node = selectableAt(target);
  let last = null;
  while (node && node !== current && current.contains(node)) {
    last = node;
    node = parentSelectable(node);
  }
  return node === current ? last : null;
}

function setMulti(nodes) {
  const list = nodes.filter((node, i) => node && nodes.indexOf(node) === i && selectionKey(node));
  ADV.multi = list.length > 1 ? list : [];
  ADV.multiKeys = ADV.multi.map(selectionKey);
  ADV.sel = list[list.length - 1] || null;
  ADV.selKey = ADV.sel ? selectionKey(ADV.sel) : null;
  ADV.selIndex = S.index;
  drawSelection();
  studioSync();
}

function toggleMulti(node) {
  const list = multiActive() ? [...ADV.multi] : ADV.sel && ADV.sel.isConnected ? [ADV.sel] : [];
  const at = list.indexOf(node);
  if (at >= 0) list.splice(at, 1);
  else list.push(node);
  setMulti(list);
}

function drawMultiBoxes() {
  const canvas = UI.canvas.getBoundingClientRect();
  const scale = UI.scale || 1;
  ADV.multi.forEach((node, i) => {
    if (!node.isConnected) return;
    const rect = rectOf(node);
    const box = document.createElement('div');
    box.className = 'kn-sel is-multi';
    box.setAttribute('data-ui', '');
    Object.assign(box.style, { left: `${(rect.left - canvas.left) / scale}px`, top: `${(rect.top - canvas.top) / scale}px`, width: `${rect.width / scale}px`, height: `${rect.height / scale}px` });
    if (i === ADV.multi.length - 1) box.innerHTML = `<span class="kn-sel-label">${esc(L('sel.count', { n: ADV.multi.length }))}</span>`;
    UI.viewport.appendChild(box);
  });
}

/* Marquee ---------------------------------------------------------------------------------------- */
function startMarquee(event) {
  const canvas = UI.canvas.getBoundingClientRect();
  const scale = UI.scale || 1;
  const box = document.createElement('div');
  box.className = 'kn-marquee';
  box.setAttribute('data-ui', '');
  UI.viewport.appendChild(box);
  ADV.drag = { kind: 'marquee', x: event.clientX, y: event.clientY, box, canvas, scale, add: event.shiftKey, rect: null };
  window.addEventListener('mousemove', marqueeMove);
  window.addEventListener('mouseup', marqueeEnd, { once: true });
}

function marqueeMove(event) {
  const drag = ADV.drag;
  if (!drag || drag.kind !== 'marquee') return;
  const left = Math.min(drag.x, event.clientX);
  const top = Math.min(drag.y, event.clientY);
  const width = Math.abs(event.clientX - drag.x);
  const height = Math.abs(event.clientY - drag.y);
  drag.rect = { left, top, right: left + width, bottom: top + height, width, height };
  Object.assign(drag.box.style, { left: `${(left - drag.canvas.left) / drag.scale}px`, top: `${(top - drag.canvas.top) / drag.scale}px`, width: `${width / drag.scale}px`, height: `${height / drag.scale}px` });
}

function marqueeEnd() {
  window.removeEventListener('mousemove', marqueeMove);
  const drag = ADV.drag;
  ADV.drag = null;
  if (!drag || drag.kind !== 'marquee') return;
  drag.box.remove();
  const area = drag.rect;
  if (!area || area.width < 8 || area.height < 8) return;
  const slide = currentEl();
  const inside = rect => rect.width + rect.height > 2 && rect.left >= area.left - 2 && rect.top >= area.top - 2 && rect.right <= area.right + 2 && rect.bottom <= area.bottom + 2;
  const candidates = Array.from(slide.querySelectorAll('.kn-layer > [data-e], .L-custom-stage > [data-e], [data-item], [data-img], [data-el], .kn-heading > [data-f], .kn-heading [data-f]'))
    .filter(node => !node.closest('[data-ui]') && selectionKey(node) && inside(rectOf(node)));
  const outer = candidates.filter(node => !candidates.some(other => other !== node && other.contains(node)));
  const base = drag.add ? (multiActive() ? ADV.multi : ADV.sel ? [ADV.sel] : []) : [];
  const list = [...base, ...outer];
  if (list.length === 1) selectNode(list[0]);
  else if (list.length) setMulti(list);
}

/* Moving several at once ------------------------------------------------------------------------- */
function startGroupDrag(x, y) {
  ADV.drag = { kind: 'group', x, y, nodes: [...ADV.multi], starts: ADV.multi.map(moveOf), moved: false };
  window.addEventListener('mousemove', groupMove);
  window.addEventListener('mouseup', groupEnd, { once: true });
}

function groupMove(event) {
  const drag = ADV.drag;
  if (!drag || drag.kind !== 'group') return;
  const scale = UI.scale || 1;
  let dx = (event.clientX - drag.x) / scale;
  let dy = (event.clientY - drag.y) / scale;
  if (!drag.moved && Math.hypot(dx, dy) < 4) return;
  drag.moved = true;
  if (event.shiftKey) {
    if (Math.abs(dx) > Math.abs(dy)) dy = 0;
    else dx = 0;
  }
  drag.dx = dx;
  drag.dy = dy;
  drag.nodes.forEach((node, i) => setMoveStyle(node, drag.starts[i].x + dx, drag.starts[i].y + dy, drag.starts[i].s));
  drawSelection();
}

function groupEnd() {
  window.removeEventListener('mousemove', groupMove);
  const drag = ADV.drag;
  ADV.drag = null;
  if (!drag || !drag.moved) return;
  commitMoves(drag.nodes, drag.starts.map(start => ({ x: start.x + drag.dx, y: start.y + drag.dy, s: start.s })));
}

/** Several moves as one undo step and one render. */
function commitMoves(nodes, moves) {
  const slide = DECK.slides[S.index];
  pushUndo();
  const map = parseTweaks(slide.tweaks);
  let tweaked = false;
  nodes.forEach((node, i) => {
    const key = selectionKey(node);
    if (!key) return;
    const move = moves[i];
    if (key.startsWith('e:')) patchCustom(slide, key.slice(2), el => setMoveStyle(el, move.x, move.y, move.s), 'data-e');
    else {
      map.set(key.slice(2), { x: move.x, y: move.y, s: move.s });
      tweaked = true;
    }
  });
  if (tweaked) writeTweaks(slide, map);
  ADV.multiKeys = nodes.map(selectionKey);
  markDirty();
  show(S.index, 0, false);
}

function nudgeMulti(dx, dy) {
  commitMoves(ADV.multi, ADV.multi.map(node => {
    const move = moveOf(node);
    return { x: move.x + dx, y: move.y + dy, s: move.s };
  }));
}

/** Patches several elements of one scene field family in a single parse, so element keys stay valid. */
function patchScene(slide, family, keys, change) {
  const prefix = family === 'layer' ? 'L' : '';
  for (const field of [family, ...Object.keys(slide).filter(key => key.startsWith(`${family}@`))]) {
    const tpl = customTemplate(slide[field] ?? slide[family], prefix);
    const nodes = keys.map(key => tpl.content.querySelector(`[data-e="${key}"]`));
    if (nodes.some(node => !node)) continue;
    change(nodes, tpl);
    tpl.content.querySelectorAll('[data-k], [data-e]').forEach(node => {
      node.removeAttribute('data-k');
      node.removeAttribute('data-e');
    });
    slide[field] = tpl.innerHTML;
  }
}

function deleteMulti() {
  const slide = DECK.slides[S.index];
  pushUndo();
  const keys = ADV.multi.map(selectionKey).filter(Boolean);
  for (const family of ['layer', 'html']) {
    const scene = keys.filter(key => key.startsWith('e:') && sceneFamily(key.slice(2)) === family).map(key => key.slice(2));
    if (scene.length) patchScene(slide, family, scene, nodes => nodes.forEach(node => node.remove()));
  }
  const items = keys.filter(key => key.startsWith('t:') && /^\w+\.\d+$/.test(key.slice(2))).map(key => key.slice(2).split('.')).sort((a, b) => Number(b[1]) - Number(a[1]));
  for (const [list, index] of items) {
    if (!Array.isArray(slide[list])) continue;
    slide[list].splice(Number(index), 1);
    shiftTweaks(slide, list, Number(index), -1);
  }
  const map = parseTweaks(slide.tweaks);
  keys.filter(key => key.startsWith('t:') && !/^\w+\.\d+$/.test(key.slice(2))).forEach(key => map.set(key.slice(2), { hide: true }));
  writeTweaks(slide, map);
  clearSelection();
  markDirty();
  show(S.index, 0, false);
}

/* Groups (free layer only) ----------------------------------------------------------------------- */
const canGroup = () => multiActive() && ADV.multi.every(node => node.parentElement?.classList.contains('kn-layer'));
const canUngroup = () => !multiActive() && ADV.sel?.classList?.contains('kn-group');

function groupSelection() {
  if (!canGroup()) return;
  const slide = DECK.slides[S.index];
  const keys = ADV.multi.map(node => node.dataset.e);
  pushUndo();
  patchScene(slide, 'layer', keys, (nodes, tpl) => {
    const group = tpl.content.ownerDocument.createElement('div');
    group.className = 'kn-group';
    group.setAttribute('data-name', L('sel.groupname'));
    const ordered = nodes.slice().sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    ordered[0].before(group);
    ordered.forEach(node => group.appendChild(node));
  });
  ADV.multi = [];
  ADV.multiKeys = [];
  ADV.selKey = null;
  markDirty();
  show(S.index, 0, false);
  const groups = currentEl()?.querySelectorAll('.kn-layer > .kn-group');
  if (groups && groups.length) selectNode(groups[groups.length - 1]);
}

function ungroupSelection() {
  if (!canUngroup()) return;
  const slide = DECK.slides[S.index];
  pushUndo();
  patchScene(slide, 'layer', [ADV.sel.dataset.e], ([group]) => {
    const move = { x: Number.parseFloat(group.style.getPropertyValue('--mx')) || 0, y: Number.parseFloat(group.style.getPropertyValue('--my')) || 0 };
    const children = Array.from(group.children);
    children.forEach(child => {
      const own = { x: Number.parseFloat(child.style.getPropertyValue('--mx')) || 0, y: Number.parseFloat(child.style.getPropertyValue('--my')) || 0, s: Number.parseFloat(child.style.getPropertyValue('--ms')) || 1 };
      setMoveStyle(child, own.x + move.x, own.y + move.y, own.s);
    });
    group.replaceWith(...children);
  });
  clearSelection();
  markDirty();
  show(S.index, 0, false);
}

