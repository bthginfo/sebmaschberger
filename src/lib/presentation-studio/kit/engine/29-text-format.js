/* Text formatting while typing: bold, italic, accent colour, highlight, bullet and numbered lists. */
const FMT = { bar: null, onSelection: null };
const FMT_GLYPHS = {
  mark: '<path d="M5 19h14"/><path d="m8.5 15 7.8-7.8a1.6 1.6 0 0 0 0-2.3l-.2-.2a1.6 1.6 0 0 0-2.3 0L6 12.5 5 16Z"/>',
  ul: '<circle cx="5" cy="7" r="1.2"/><circle cx="5" cy="12" r="1.2"/><circle cx="5" cy="17" r="1.2"/><path d="M9.5 7H20M9.5 12H20M9.5 17H20"/>',
  ol: '<path d="M4 5.5h1.5v4M4 9.5h3M4 14.5c.4-.6 1-.9 1.6-.9.8 0 1.4.5 1.4 1.2 0 1.2-3 2-3 3.4h3M10 7h10M10 12h10M10 17h10"/>',
  clear: '<path d="M6 5h12M12 5l-3 14M4 19l16-14"/>',
};
const fmtGlyph = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${FMT_GLYPHS[name]}</svg>`;

function fmtTools() {
  const T = (de, en) => (UI_LANG === 'en' ? en : de);
  return [
    ['bold', '<b>B</b>', T('Fett (Strg+B)', 'Bold (Ctrl+B)')],
    ['italic', '<i>I</i>', T('Kursiv (Strg+I)', 'Italic (Ctrl+I)')],
    ['accent', '<span class="kn-fmt-a">A</span>', T('Akzentfarbe', 'Accent colour')],
    ['mark', fmtGlyph('mark'), T('Markieren', 'Highlight')],
    ['ul', fmtGlyph('ul'), T('Aufzählung (Strg+Shift+8)', 'Bullet list (Ctrl+Shift+8)')],
    ['ol', fmtGlyph('ol'), T('Nummerierte Liste (Strg+Shift+7)', 'Numbered list (Ctrl+Shift+7)')],
    ['clear', fmtGlyph('clear'), T('Formatierung entfernen', 'Clear formatting')],
  ];
}

/** Lists are rendered as spans (valid inside any text element); while editing they become real lists. */
function richStart(el) {
  el.querySelectorAll('span.kn-rt-ul, span.kn-rt-ol').forEach(span => {
    const list = document.createElement(span.classList.contains('kn-rt-ol') ? 'ol' : 'ul');
    list.className = span.className;
    span.querySelectorAll(':scope > .kn-rt-li').forEach(item => {
      const li = document.createElement('li');
      li.className = 'kn-rt-li';
      li.innerHTML = item.innerHTML;
      list.appendChild(li);
    });
    span.replaceWith(list);
  });
  if (el.hasAttribute('data-raw')) return;
  const multi = el.hasAttribute('data-multi') || el.hasAttribute('data-k');
  document.body.insertAdjacentHTML('beforeend', `<div class="kn-fmtbar" role="toolbar" data-ui>${fmtTools()
    .filter(([name]) => multi || (name !== 'ul' && name !== 'ol'))
    .map(([name, glyph, label]) => `<button type="button" data-fmt="${name}" title="${esc(label)}" aria-label="${esc(label)}" aria-pressed="false">${glyph}</button>`)
    .join('')}</div>`);
  FMT.bar = $('.kn-fmtbar');
  FMT.bar.addEventListener('mousedown', event => {
    event.preventDefault();
    const button = event.target.closest('[data-fmt]');
    if (button) applyFormat(button.dataset.fmt);
  });
  placeFmtBar(el);
  FMT.onSelection = () => syncFmtBar();
  document.addEventListener('selectionchange', FMT.onSelection);
}

function richEnd() {
  if (FMT.onSelection) document.removeEventListener('selectionchange', FMT.onSelection);
  FMT.onSelection = null;
  FMT.bar?.remove();
  FMT.bar = null;
}

function placeFmtBar(el) {
  if (!FMT.bar) return;
  const rect = el.getBoundingClientRect();
  const bar = FMT.bar.getBoundingClientRect();
  const above = rect.top - bar.height - 12;
  FMT.bar.style.top = `${above > 8 ? above : Math.min(window.innerHeight - bar.height - 8, rect.bottom + 12)}px`;
  FMT.bar.style.left = `${clamp(rect.left, 8, window.innerWidth - bar.width - 8)}px`;
}

/** The inline element of a tag around the caret or selection, inside the field being edited. */
function fmtAround(selector) {
  const selection = window.getSelection();
  if (!selection.rangeCount || !EDIT.el) return null;
  const node = selection.getRangeAt(0).commonAncestorContainer;
  const host = (node.nodeType === 1 ? node : node.parentElement)?.closest(selector);
  return host && EDIT.el.contains(host) && host !== EDIT.el ? host : null;
}

function syncFmtBar() {
  if (!FMT.bar || !EDIT.el) return;
  const state = {
    bold: Boolean(fmtAround('strong, b')),
    italic: Boolean(fmtAround('i')),
    accent: Boolean(fmtAround('em')),
    mark: Boolean(fmtAround('mark')),
    ul: Boolean(fmtAround('ul')),
    ol: Boolean(fmtAround('ol')),
  };
  FMT.bar.querySelectorAll('[data-fmt]').forEach(button => button.setAttribute('aria-pressed', String(Boolean(state[button.dataset.fmt]))));
}

/** Accent and highlight have no browser command: wrap the selection, or unwrap when already inside. */
function toggleWrap(tag) {
  const host = fmtAround(tag);
  if (host) {
    host.replaceWith(...host.childNodes);
    return;
  }
  const selection = window.getSelection();
  if (!selection.rangeCount || selection.isCollapsed) return;
  const range = selection.getRangeAt(0);
  if (!EDIT.el.contains(range.commonAncestorContainer)) return;
  const node = document.createElement(tag);
  node.appendChild(range.extractContents());
  range.insertNode(node);
  const again = document.createRange();
  again.selectNodeContents(node);
  selection.removeAllRanges();
  selection.addRange(again);
}

function applyFormat(name) {
  if (!EDIT.el) return;
  EDIT.el.focus({ preventScroll: true });
  const multi = EDIT.el.hasAttribute('data-multi') || EDIT.k !== undefined;
  if (name === 'bold') document.execCommand('bold');
  else if (name === 'italic') document.execCommand('italic');
  else if (name === 'accent') toggleWrap('em');
  else if (name === 'mark') toggleWrap('mark');
  else if ((name === 'ul' || name === 'ol') && multi) {
    // The list command can drop the caret at the start of the item; typing goes on at the end.
    const selection = window.getSelection();
    const probe = selection.rangeCount ? selection.getRangeAt(0).cloneRange() : null;
    let atEnd = false;
    if (probe && probe.collapsed) {
      probe.setEnd(EDIT.el, EDIT.el.childNodes.length);
      atEnd = !probe.toString().trim();
    }
    document.execCommand(name === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
    const item = atEnd ? [...EDIT.el.querySelectorAll('li')].pop() : null;
    if (item) {
      const caret = document.createRange();
      caret.selectNodeContents(item);
      caret.collapse(false);
      selection.removeAllRanges();
      selection.addRange(caret);
    }
  } else if (name === 'clear') {
    document.execCommand('removeFormat');
    const selection = window.getSelection();
    if (selection.rangeCount) {
      const range = selection.getRangeAt(0);
      EDIT.el.querySelectorAll('strong, b, i, em, mark, code').forEach(node => {
        if (range.intersectsNode(node)) node.replaceWith(...node.childNodes);
      });
    }
  }
  syncFmtBar();
  placeFmtBar(EDIT.el);
}

/** Keys while editing: Enter inside a list adds an item (or leaves an empty one); format shortcuts. */
function richKey(event) {
  const mod = event.ctrlKey || event.metaKey;
  if (mod && event.shiftKey && (event.code === 'Digit8' || event.code === 'Digit7')) {
    event.preventDefault();
    applyFormat(event.code === 'Digit8' ? 'ul' : 'ol');
    return true;
  }
  if (mod && !event.shiftKey && event.key.toLowerCase() === 'u') {
    event.preventDefault();
    return true;
  }
  if (mod && !event.shiftKey && /^[bi]$/i.test(event.key)) {
    event.preventDefault();
    applyFormat(event.key.toLowerCase() === 'b' ? 'bold' : 'italic');
    return true;
  }
  if (event.key === 'Enter' && !mod) {
    const li = fmtAround('li');
    if (!li) return false;
    event.preventDefault();
    splitListItem(li);
    setTimeout(() => placeFmtBar(EDIT.el), 0);
    return true;
  }
  return false;
}

/** Enter in a list item: a new item after it, or – on an empty item – leave the list. */
function splitListItem(li) {
  const selection = window.getSelection();
  const range = selection.getRangeAt(0);
  range.deleteContents();
  const caret = document.createRange();
  if (!li.textContent.trim()) {
    const list = li.parentElement;
    li.remove();
    const br = document.createElement('br');
    list.after(br);
    if (!list.querySelector('li')) list.remove();
    caret.setStartAfter(br);
  } else {
    const rest = document.createRange();
    rest.setStart(range.endContainer, range.endOffset);
    rest.setEnd(li, li.childNodes.length);
    const next = document.createElement('li');
    next.className = li.className;
    next.appendChild(rest.extractContents());
    if (!next.textContent) next.appendChild(document.createElement('br'));
    li.after(next);
    caret.setStart(next, 0);
  }
  caret.collapse(true);
  selection.removeAllRanges();
  selection.addRange(caret);
}

