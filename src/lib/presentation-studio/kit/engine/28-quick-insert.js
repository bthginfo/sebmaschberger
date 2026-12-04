/* A file chosen on the studio home page travels via IndexedDB (same origin) to the new studio deck. */
function takePendingPptx() {
  return new Promise(resolve => {
    let request;
    try {
      request = indexedDB.open('keynote-studio', 1);
    } catch {
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => request.result.createObjectStore('pending');
    request.onerror = () => resolve(null);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('pending', 'readwrite');
      const store = tx.objectStore('pending');
      const get = store.get('pptx');
      get.onsuccess = () => {
        store.delete('pptx');
        resolve(get.result || null);
      };
      get.onerror = () => resolve(null);
    };
  });
}

/* Quick insert from the toolbar: pick text, a shape or a line, then click or drag on the slide – like in PowerPoint. */
const DRAW = { tool: null, drag: null, pop: null };
const DRAW_GLYPHS = {
  plaintext: '<path d="M5 6h14M12 6v13M9 19h6"/>',
  rect: '<rect x="3.5" y="5.5" width="17" height="13" rx="1"/>',
  rounded: '<rect x="3.5" y="5.5" width="17" height="13" rx="4"/>',
  circle: '<circle cx="12" cy="12" r="8"/>',
  pill: '<rect x="2.5" y="8" width="19" height="8" rx="4"/>',
  textbox: '<rect x="3.5" y="5.5" width="17" height="13" rx="3"/><path d="M8 10.5h8M8 13.5h5"/>',
  triangle: '<path d="M12 4 21 19H3Z"/>',
  diamond: '<path d="M12 3 21 12 12 21 3 12Z"/>',
  hexagon: '<path d="M7.5 4h9L21 12l-4.5 8h-9L3 12Z"/>',
  star: '<path d="m12 3 2.6 6 6.4.4-5 4.1 1.6 6.3L12 16.4 6.4 19.8 8 13.5l-5-4.1L9.4 9Z"/>',
  chevron: '<path d="M3 5h12l6 7-6 7H3l6-7Z"/>',
  blockarrow: '<path d="M3 9h11V5l7 7-7 7v-4H3Z"/>',
  parallelogram: '<path d="M7 5h14l-4 14H3Z"/>',
  bubble: '<path d="M3 4h18v12H10l-5 4v-4H3Z"/>',
  line: '<path d="M4 18 20 6"/>',
  arrowline: '<path d="M4 18 19 7"/><path d="M13 6h6v6"/>',
  dashed: '<path d="M4 18 20 6" stroke-dasharray="3 3"/>',
  double: '<path d="M5 17 19 7"/><path d="M14 6.5h5v5M10 17.5H5v-5"/>',
  curvearrow: '<path d="M4 18C6 8 14 6 19 8"/><path d="M15 5l4 3-3 4"/>',
  shapes: '<circle cx="8" cy="8" r="4.5"/><rect x="12.5" y="12.5" width="8" height="8" rx="1"/><path d="M7.5 14 11 20H4Z"/>',
};
const DRAW_MAIN = ['plaintext', 'rect', 'circle', 'line', 'arrowline'];
const DRAW_MORE = ['rounded', 'textbox', 'pill', 'triangle', 'diamond', 'hexagon', 'star', 'chevron', 'blockarrow', 'parallelogram', 'bubble', 'dashed', 'double', 'curvearrow'];
const drawGlyph = id => `<svg class="kn-glyph" viewBox="0 0 24 24" aria-hidden="true">${DRAW_GLYPHS[id] || ''}</svg>`;
const drawName = id => {
  const def = ELEMENTS.find(item => item.id === id);
  return def ? (UI_LANG === 'en' ? def.en : def.de) : id;
};
const drawIsLine = id => Boolean(ELEMENTS.find(item => item.id === id)?.html(() => '').includes('kn-conn'));
/** Tools without a visible toolbar button (the compact toolbar hides some) are offered in the shapes popover. */
const drawInPopover = id => DRAW_MORE.includes(id) || !$(`.kn-toolbar [data-draw="${id}"]`)?.offsetParent;

function drawToolbarHTML() {
  const button = id => `<button type="button" class="kn-tool" data-draw="${id}" title="${esc(`${drawName(id)} – ${L('draw.hint')}`)}" aria-label="${esc(drawName(id))}" aria-pressed="false">${drawGlyph(id)}</button>`;
  return `<div class="kn-tool-group kn-tool-draw" role="group" aria-label="${esc(L('draw.group'))}">${DRAW_MAIN.map(button).join('')}<button type="button" class="kn-tool kn-tool-more" data-draw-more title="${esc(L('draw.more'))}" aria-label="${esc(L('draw.more'))}" aria-expanded="false">${drawGlyph('shapes')}${icon('expand')}</button></div>`;
}

function setupDrawTools(toolbar) {
  toolbar.addEventListener('click', event => {
    const tool = event.target.closest('[data-draw]');
    if (tool) armDraw(tool.dataset.draw);
    else if (event.target.closest('[data-draw-more]')) toggleDrawMore(event.target.closest('[data-draw-more]'));
  });
  window.addEventListener(
    'keydown',
    event => {
      if (event.key === 'Escape' && (DRAW.tool || DRAW.pop)) {
        event.stopPropagation();
        closeDrawMore();
        disarmDraw();
      }
    },
    true,
  );
}

function armDraw(id) {
  closeDrawMore();
  if (DRAW.tool === id) {
    disarmDraw();
    return;
  }
  commitActiveEdit();
  DRAW.tool = id;
  UI.root.classList.add('is-drawing');
  $$('.kn-toolbar [data-draw]').forEach(button => button.setAttribute('aria-pressed', String(button.dataset.draw === id)));
  const more = $('.kn-toolbar [data-draw-more]');
  if (more) more.classList.toggle('is-armed', drawInPopover(id));
  toast(L('draw.arm', { name: drawName(id) }), 2400);
}

function disarmDraw() {
  DRAW.tool = null;
  UI.root?.classList.remove('is-drawing');
  $$('.kn-toolbar [data-draw]').forEach(button => button.setAttribute('aria-pressed', 'false'));
  $('.kn-toolbar [data-draw-more]')?.classList.remove('is-armed');
}

function toggleDrawMore(button) {
  if (DRAW.pop) {
    closeDrawMore();
    return;
  }
  const tools = [...DRAW_MAIN, ...DRAW_MORE].filter(drawInPopover);
  document.body.insertAdjacentHTML('beforeend', `<div class="kn-draw-pop" role="menu" data-ui>${tools.map(id => `<button type="button" role="menuitem" data-draw-pick="${id}"${DRAW.tool === id ? ' aria-pressed="true"' : ''}>${drawGlyph(id)}<span>${esc(drawName(id))}</span></button>`).join('')}</div>`);
  const pop = $('.kn-draw-pop');
  const rect = button.getBoundingClientRect();
  pop.style.top = `${rect.bottom + 10}px`;
  pop.style.left = `${Math.max(12, Math.min(window.innerWidth - pop.offsetWidth - 12, rect.right - pop.offsetWidth))}px`;
  button.setAttribute('aria-expanded', 'true');
  const outside = event => {
    if (!pop.contains(event.target) && !button.contains(event.target)) closeDrawMore();
  };
  DRAW.pop = { pop, button, outside };
  document.addEventListener('mousedown', outside, true);
  pop.addEventListener('click', event => {
    const pick = event.target.closest('[data-draw-pick]');
    if (pick) armDraw(pick.dataset.drawPick);
  });
}

function closeDrawMore() {
  if (!DRAW.pop) return;
  DRAW.pop.pop.remove();
  DRAW.pop.button.setAttribute('aria-expanded', 'false');
  document.removeEventListener('mousedown', DRAW.pop.outside, true);
  DRAW.pop = null;
}

/** Click = default size at that point, drag = exact box (lines: start to end). Shift keeps squares and 45° lines. */
function startDraw(event) {
  event.preventDefault();
  commitActiveEdit();
  const tool = DRAW.tool;
  const canvas = UI.canvas.getBoundingClientRect();
  const scale = UI.scale || 1;
  const at = e => ({ x: clamp((e.clientX - canvas.left) / scale, 0, 1920), y: clamp((e.clientY - canvas.top) / scale, 0, 1080) });
  const line = drawIsLine(tool);
  const start = at(event);
  const ghost = document.createElementNS(line ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', line ? 'svg' : 'div');
  ghost.setAttribute('class', `kn-draw-ghost${line ? ' is-line' : ''}`);
  ghost.setAttribute('data-ui', '');
  if (line) {
    ghost.setAttribute('viewBox', '0 0 1920 1080');
    ghost.innerHTML = `<line x1="${start.x}" y1="${start.y}" x2="${start.x}" y2="${start.y}"/>`;
  }
  UI.viewport.appendChild(ghost);
  let end = start;
  const shape = e => {
    end = at(e);
    if (e.shiftKey && line) {
      const angle = Math.round(Math.atan2(end.y - start.y, end.x - start.x) / (Math.PI / 4)) * (Math.PI / 4);
      const length = Math.hypot(end.x - start.x, end.y - start.y);
      end = { x: start.x + Math.cos(angle) * length, y: start.y + Math.sin(angle) * length };
    } else if (e.shiftKey) {
      const size = Math.max(Math.abs(end.x - start.x), Math.abs(end.y - start.y));
      end = { x: start.x + Math.sign(end.x - start.x || 1) * size, y: start.y + Math.sign(end.y - start.y || 1) * size };
    }
    if (line) {
      const l = ghost.firstElementChild;
      l.setAttribute('x2', end.x);
      l.setAttribute('y2', end.y);
    } else Object.assign(ghost.style, { left: `${Math.min(start.x, end.x)}px`, top: `${Math.min(start.y, end.y)}px`, width: `${Math.abs(end.x - start.x)}px`, height: `${Math.abs(end.y - start.y)}px` });
  };
  const move = e => shape(e);
  const up = e => {
    window.removeEventListener('mousemove', move);
    shape(e);
    ghost.remove();
    const def = ELEMENTS.find(item => item.id === tool);
    const dragged = Math.hypot(end.x - start.x, end.y - start.y) > 10;
    let place;
    if (line) {
      const [x2, y2] = dragged ? [end.x, end.y] : [start.x + (def.w || 400), start.y];
      place = { pts: `${Math.round(start.x)} ${Math.round(start.y)} ${Math.round(x2)} ${Math.round(y2)}${tool === 'curvearrow' ? ` ${Math.round((start.x + x2) / 2)} ${Math.round(Math.min(start.y, y2) - 120)}` : ''}` };
    } else if (dragged) {
      place = { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.max(40, Math.abs(end.x - start.x)), h: tool === 'plaintext' ? null : Math.max(30, Math.abs(end.y - start.y)) };
    } else {
      const w = def.w || 360;
      const h = def.h || 160;
      place = { x: clamp(start.x - w / 2, 0, 1920 - w), y: clamp(start.y - (def.h ? h / 2 : 30), 0, 1040), w, h: def.h ?? null };
    }
    disarmDraw();
    const node = insertElement(tool, place);
    if (tool === 'plaintext' && node) {
      const field = node.matches('[data-k]') ? node : node.querySelector('[data-k]');
      if (field) {
        clearSelection();
        startEdit(field, -1, -1);
      }
    }
  };
  window.addEventListener('mousemove', move);
  window.addEventListener('mouseup', up, { once: true });
}

