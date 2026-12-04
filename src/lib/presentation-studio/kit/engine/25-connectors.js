/* Connectors: lines and arrows with draggable start, end and bend – free layer elements (svg.kn-conn) and
   layout geometry (data-geo, e.g. the process loop, stored in the slide field "geo"). Plus a rotate handle. */
const CONN_DEFAULT = '760 540 1160 540';

function connPoints(text) {
  const n = String(text || '').trim().split(/[\s,]+/).map(Number).filter(Number.isFinite);
  if (n.length < 4) return null;
  const [x1, y1, x2, y2] = n;
  const curved = n.length >= 6;
  return { p0: [x1, y1], p2: [x2, y2], c: curved ? [n[4], n[5]] : [(x1 + x2) / 2, (y1 + y2) / 2], curved };
}

const connText = g => [...g.p0, ...g.p2, ...(g.curved ? g.c : [])].map(v => Math.round(v)).join(' ');
const bezMid = g => [0.25 * g.p0[0] + 0.5 * g.c[0] + 0.25 * g.p2[0], 0.25 * g.p0[1] + 0.5 * g.c[1] + 0.25 * g.p2[1]];

function unitFrom(from, to) {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

function arrowHead(tip, u, sw) {
  const length = sw * 5.5;
  const half = sw * 3;
  const bx = tip[0] - u[0] * length;
  const by = tip[1] - u[1] * length;
  return `<polygon class="kn-conn-head" points="${f1(tip[0])},${f1(tip[1])} ${f1(bx - u[1] * half)},${f1(by + u[0] * half)} ${f1(bx + u[1] * half)},${f1(by - u[0] * half)}"/>`;
}

/** Inner SVG: a wide invisible hit path, the visible line (shortened under arrowheads) and the heads. */
function connectorSvg(g, head = 'end', sw = 4) {
  const width = Math.max(Number(sw) || 4, 2);
  const end = ['end', 'both'].includes(head);
  const start = ['start', 'both'].includes(head);
  const uEnd = unitFrom(g.curved ? g.c : g.p0, g.p2);
  const uStart = unitFrom(g.curved ? g.c : g.p2, g.p0);
  const cut = width * 4;
  const a = start ? [g.p0[0] - uStart[0] * cut, g.p0[1] - uStart[1] * cut] : g.p0;
  const b = end ? [g.p2[0] - uEnd[0] * cut, g.p2[1] - uEnd[1] * cut] : g.p2;
  const path = (p, q) => `M${f1(p[0])},${f1(p[1])} Q${f1(g.c[0])},${f1(g.c[1])} ${f1(q[0])},${f1(q[1])}`;
  return `<path class="kn-conn-hit" d="${path(g.p0, g.p2)}"/><path class="kn-conn-line" d="${path(a, b)}"/>${end ? arrowHead(g.p2, uEnd, width) : ''}${start ? arrowHead(g.p0, uStart, width) : ''}`;
}

function renderConnector(svg) {
  const g = connPoints(svg.dataset.pts) || connPoints(CONN_DEFAULT);
  if (svg.classList.contains('kn-conn')) svg.setAttribute('viewBox', '0 0 1920 1080');
  const sw = Number.parseFloat(svg.style.getPropertyValue('--sw')) || 4;
  svg.innerHTML = connectorSvg(g, svg.dataset.head || 'end', sw);
}

/* Layout geometry overrides: "key = x1 y1 x2 y2 [cx cy]" per line in the slide field geo. */
function parseGeo(text) {
  const map = new Map();
  for (const line of String(text || '').split('\n')) {
    const match = line.match(/^\s*(\S+)\s*=\s*(.+?)\s*$/);
    if (match && connPoints(match[2])) map.set(match[1], match[2]);
  }
  return map;
}

function writeGeo(slide, key, value) {
  const map = parseGeo(slide.geo);
  if (value) map.set(key, value);
  else map.delete(key);
  if (map.size) slide.geo = Array.from(map, ([name, pts]) => `${name} = ${pts}`).join('\n');
  else delete slide.geo;
}

const geoNodeOf = node => (node && node.matches && node.matches('svg.kn-conn, svg[data-geo]') ? node : null);

/* Handles ---------------------------------------------------------------------------------------- */
function clearAnchors() {
  UI.viewport?.querySelectorAll('.kn-anchor').forEach(handle => handle.remove());
}

function drawAnchors(node) {
  clearAnchors();
  const svg = geoNodeOf(node);
  const g = svg && connPoints(svg.dataset.pts);
  const ctm = svg && svg.getScreenCTM();
  if (!g || !ctm) return;
  const canvas = UI.canvas.getBoundingClientRect();
  const scale = UI.scale || 1;
  const names = UI_LANG === 'en' ? ['Start', 'End', 'Bend'] : ['Start', 'Ende', 'Biegung'];
  [g.p0, g.p2, bezMid(g)].forEach((p, i) => {
    const pt = new DOMPoint(p[0], p[1]).matrixTransform(ctm);
    const handle = document.createElement('i');
    handle.className = `kn-anchor${i === 2 ? ' is-bend' : ''}`;
    handle.setAttribute('data-ui', '');
    handle.dataset.anchor = String(i);
    handle.title = names[i];
    handle.style.left = `${(pt.x - canvas.left) / scale}px`;
    handle.style.top = `${(pt.y - canvas.top) / scale}px`;
    UI.viewport.appendChild(handle);
  });
}

function startAnchorDrag(node, index) {
  const svg = geoNodeOf(node);
  const g = svg && connPoints(svg.dataset.pts);
  const ctm = svg && svg.getScreenCTM();
  if (!g || !ctm) return;
  ADV.drag = { kind: 'anchor', node: svg, index, g, inv: ctm.inverse(), moved: false };
  window.addEventListener('mousemove', anchorMove);
  window.addEventListener('mouseup', anchorEnd, { once: true });
}

function anchorMove(event) {
  const drag = ADV.drag;
  if (!drag || drag.kind !== 'anchor') return;
  drag.moved = true;
  const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(drag.inv);
  const g = drag.g;
  let x = p.x;
  let y = p.y;
  if (event.shiftKey && drag.index < 2) {
    const other = drag.index === 0 ? g.p2 : g.p0;
    if (Math.abs(x - other[0]) > Math.abs(y - other[1])) y = other[1];
    else x = other[0];
  }
  if (drag.index === 2) {
    g.c = [2 * x - (g.p0[0] + g.p2[0]) / 2, 2 * y - (g.p0[1] + g.p2[1]) / 2];
    g.curved = true;
  } else {
    const before = bezMid(g);
    if (drag.index === 0) g.p0 = [x, y];
    else g.p2 = [x, y];
    if (!g.curved) g.c = [(g.p0[0] + g.p2[0]) / 2, (g.p0[1] + g.p2[1]) / 2];
    else g.c = [2 * before[0] - (g.p0[0] + g.p2[0]) / 2, 2 * before[1] - (g.p0[1] + g.p2[1]) / 2];
  }
  drag.node.dataset.pts = connText(g);
  renderConnector(drag.node);
  drawSelection();
}

function anchorEnd() {
  window.removeEventListener('mousemove', anchorMove);
  const drag = ADV.drag;
  ADV.drag = null;
  if (!drag || !drag.moved) return;
  const value = connText(drag.g);
  if (drag.node.dataset.geo) {
    pushUndo();
    writeGeo(DECK.slides[S.index], drag.node.dataset.geo, value);
    markDirty();
    show(S.index, 0, false);
  } else commitStyle(drag.node, el => el.setAttribute('data-pts', value));
}

function startRotate(node, event) {
  const rect = node.getBoundingClientRect();
  ADV.drag = { kind: 'rotate', node, cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, deg: Number.parseFloat(node.style.rotate) || 0, moved: false };
  event.preventDefault();
  window.addEventListener('mousemove', rotateMove);
  window.addEventListener('mouseup', rotateEnd, { once: true });
}

function rotateMove(event) {
  const drag = ADV.drag;
  if (!drag || drag.kind !== 'rotate') return;
  drag.moved = true;
  let deg = (Math.atan2(event.clientY - drag.cy, event.clientX - drag.cx) * 180) / Math.PI + 90;
  deg = event.shiftKey ? Math.round(deg / 15) * 15 : Math.round(deg);
  deg = ((deg + 540) % 360) - 180;
  drag.deg = deg;
  drag.node.style.rotate = deg ? `${deg}deg` : '';
  drawSelection();
}

function rotateEnd() {
  window.removeEventListener('mousemove', rotateMove);
  const drag = ADV.drag;
  ADV.drag = null;
  if (drag && drag.moved) commitStyle(drag.node, el => (el.style.rotate = drag.deg ? `${drag.deg}deg` : ''));
}

/** Connector commands from the inspector. */
function connectorCommand(node, command) {
  const svg = geoNodeOf(node);
  if (!svg) return;
  if (command === 'reset' && svg.dataset.geo) {
    pushUndo();
    writeGeo(DECK.slides[S.index], svg.dataset.geo, null);
    markDirty();
    show(S.index, 0, false);
    return;
  }
  const change = el => {
    const g = connPoints(el.getAttribute('data-pts')) || connPoints(CONN_DEFAULT);
    if (command === 'straight') g.curved = false;
    if (command === 'flip') [g.p0, g.p2] = [g.p2, g.p0];
    el.setAttribute('data-pts', connText(g));
  };
  if (svg.dataset.geo) {
    const g = connPoints(svg.dataset.pts);
    if (command === 'straight') g.curved = false;
    if (command === 'flip') [g.p0, g.p2] = [g.p2, g.p0];
    pushUndo();
    writeGeo(DECK.slides[S.index], svg.dataset.geo, connText(g));
    markDirty();
    show(S.index, 0, false);
  } else commitStyle(svg, change);
}

