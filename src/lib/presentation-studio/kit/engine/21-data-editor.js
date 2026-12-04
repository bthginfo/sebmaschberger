/* Data editor ("mini Excel") for charts and tables, plus one-click rows/columns on table slides. */
const GRID_SCHEMAS = {
  columns: { kind: 'fields', fields: ['label', 'value'], text: ['label'] },
  chart: { kind: 'fields', fields: ['label', 'value'], text: ['label'] },
  donut: { kind: 'fields', fields: ['label', 'value'], text: ['label'] },
  funnel: { kind: 'fields', fields: ['label', 'value', 'text'], text: ['label', 'text'] },
  stats: { kind: 'fields', fields: ['value', 'label', 'text'], text: ['label', 'text'] },
  kpi: { kind: 'fields', fields: ['label', 'value', 'delta', 'note', 'trend'], text: ['label', 'note'] },
  line: { kind: 'matrix', rowKey: 'label', corner: ['Reihe', 'Series'], numeric: true },
  table: { kind: 'matrix', rowKey: 'title', corner: null, numeric: false },
  rings: { kind: 'fields', fields: ['value', 'label', 'text'], text: ['label', 'text'] },
  progress: { kind: 'fields', fields: ['title', 'value', 'state', 'text'], text: ['title', 'state', 'text'] },
  waterfall: { kind: 'fields', fields: ['label', 'value', 'tone'], text: ['label'] },
  versus: { kind: 'fields', fields: ['label', 'value', 'text'], text: ['label', 'text'] },
  checklist: { kind: 'fields', fields: ['title', 'state', 'tag', 'text'], text: ['title', 'tag', 'text'] },
  icongrid: { kind: 'fields', fields: ['icon', 'title', 'text'], text: ['title', 'text'] },
};
const FIELD_NAMES = { label: ['Bezeichnung', 'Label'], value: ['Wert', 'Value'], text: ['Text', 'Text'], delta: ['Veränderung', 'Change'], note: ['Hinweis', 'Note'], trend: ['Verlauf (Werte mit |)', 'Trend (values with |)'], title: ['Titel', 'Title'], state: ['Status', 'Status'], tone: ['Art (total = Summe)', 'Kind (total = sum)'], tag: ['Termin / Tag', 'Due / tag'], icon: ['Icon', 'Icon'] };
const splitPipes = value => String(value ?? '').split(/\s*\|\s*/).map(part => part.trim());
const joinPipes = list => list.map(cell => String(cell ?? '').replace(/\|/g, '/').trim() || '–').join(' | ');

/** Grid rows as plain strings in the active language. */
function gridFromSlide(slide, schema) {
  const view = localized(slide);
  const items = view.items || [];
  if (schema.kind === 'fields') return { head: schema.fields.map(name => T(...(FIELD_NAMES[name] || [name, name]))), rows: items.map(item => schema.fields.map(name => String(item[name] ?? item[name === 'label' ? 'title' : name] ?? ''))) };
  const labels = view.labels ? splitPipes(view.labels) : [];
  if (schema.corner) return { head: [T(...schema.corner), ...labels], rows: items.map(item => [String(item[schema.rowKey] ?? item.title ?? ''), ...splitPipes(item.values)]) };
  return { head: labels, rows: items.map(item => [String(item[schema.rowKey] ?? ''), ...splitPipes(item.values)]) };
}

function gridToSlide(slide, schema, grid) {
  const cols = grid.head.length;
  const write = (obj, key, value, text) => {
    if (text) setText(obj, key, value);
    else if (value === '') delete obj[key];
    else obj[key] = value;
  };
  const old = Array.isArray(slide.items) ? slide.items : [];
  const items = grid.rows.map((row, i) => (old[i] && typeof old[i] === 'object' ? old[i] : {}));
  if (schema.kind === 'fields') {
    grid.rows.forEach((row, i) => schema.fields.forEach((name, j) => write(items[i], name === 'label' && items[i].title !== undefined && items[i].label === undefined ? 'title' : name, row[j] ?? '', schema.text.includes(name))));
    slide.items = items;
    return;
  }
  const head = schema.corner ? grid.head.slice(1) : grid.head;
  setText(slide, 'labels', joinPipes(head));
  grid.rows.forEach((row, i) => {
    setText(items[i], schema.rowKey, row[0] ?? '');
    const values = joinPipes(Array.from({ length: cols - 1 }, (_, j) => row[j + 1] ?? ''));
    if (schema.numeric) items[i].values = values;
    else setText(items[i], 'values', values);
  });
  slide.items = items;
}

function openDataEditor() {
  commitActiveEdit();
  const slide = DECK.slides[S.index];
  const schema = GRID_SCHEMAS[slide.layout];
  if (!schema) return;
  const grid = gridFromSlide(slide, schema);
  if (!grid.rows.length) grid.rows.push(grid.head.map(() => ''));
  const modal = openModal(
    `<div class="kn-grid-ed"><header class="kn-modal-head"><div><strong>${esc(T('Daten bearbeiten', 'Edit data'))}</strong><span>${esc(T('Zellen anklicken und tippen · aus Excel einfügen mit Strg+V · Tab springt weiter', 'Click cells and type · paste from Excel with Ctrl+V · Tab moves on'))}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header>
  <div class="kn-grid-wrap kn-scroll"><table class="kn-grid"></table></div>
  <footer class="kn-modal-foot"><button type="button" class="kn-btn" data-g="row">${icon('add')}${esc(T('Zeile', 'Row'))}</button>${schema.kind === 'matrix' ? `<button type="button" class="kn-btn" data-g="col">${icon('add')}${esc(T('Spalte', 'Column'))}</button>` : ''}<span class="kn-grid-count"></span><button type="button" class="kn-btn is-primary" data-g="apply">${icon('check')}${esc(T('Übernehmen', 'Apply'))}</button></footer></div>`,
    'is-wide',
  );
  const table = modal.querySelector('.kn-grid');
  const draw = () => {
    const fixedHead = schema.kind === 'fields';
    table.innerHTML = `<thead><tr><th class="kn-grid-corner"></th>${grid.head.map((name, j) => `<th><span contenteditable="${fixedHead ? 'false' : 'plaintext-only'}" data-h="${j}">${esc(name)}</span>${!fixedHead && j > 0 && grid.head.length > 2 ? `<button type="button" data-delcol="${j}" title="${esc(T('Spalte löschen', 'Delete column'))}">${icon('close')}</button>` : ''}</th>`).join('')}</tr></thead><tbody>${grid.rows
      .map((row, i) => `<tr><th><span>${i + 1}</span><button type="button" data-delrow="${i}" title="${esc(T('Zeile löschen', 'Delete row'))}">${icon('close')}</button></th>${grid.head.map((_, j) => `<td contenteditable="plaintext-only" data-r="${i}" data-c="${j}">${esc(row[j] ?? '')}</td>`).join('')}</tr>`)
      .join('')}</tbody>`;
    modal.querySelector('.kn-grid-count').textContent = `${grid.rows.length} × ${grid.head.length}`;
  };
  draw();
  table.addEventListener('input', event => {
    const cell = event.target.closest('[data-r], [data-h]');
    if (!cell) return;
    if (cell.dataset.h !== undefined) grid.head[Number(cell.dataset.h)] = cell.textContent.trim();
    else grid.rows[Number(cell.dataset.r)][Number(cell.dataset.c)] = cell.textContent.trim();
  });
  table.addEventListener('paste', event => {
    const cell = event.target.closest('[data-r]');
    const text = event.clipboardData.getData('text/plain');
    if (!cell || !/[\t\n]/.test(text.trim())) return;
    event.preventDefault();
    const rows = text.replace(/\r/g, '').replace(/\n$/, '').split('\n').map(line => line.split('\t'));
    const r0 = Number(cell.dataset.r);
    const c0 = Number(cell.dataset.c);
    rows.forEach((cells, i) => {
      while (grid.rows.length <= r0 + i) grid.rows.push(grid.head.map(() => ''));
      cells.forEach((value, j) => {
        if (c0 + j >= grid.head.length) {
          if (schema.kind !== 'matrix') return;
          grid.head.push('');
          grid.rows.forEach(row => row.push(''));
        }
        grid.rows[r0 + i][c0 + j] = value.trim();
      });
    });
    draw();
  });
  modal.addEventListener('click', event => {
    const delRow = event.target.closest('[data-delrow]');
    const delCol = event.target.closest('[data-delcol]');
    const action = event.target.closest('[data-g]')?.dataset.g;
    if (delRow && grid.rows.length > 1) grid.rows.splice(Number(delRow.dataset.delrow), 1);
    else if (delCol) {
      const j = Number(delCol.dataset.delcol);
      grid.head.splice(j, 1);
      grid.rows.forEach(row => row.splice(j, 1));
    } else if (action === 'row') grid.rows.push(grid.head.map(() => ''));
    else if (action === 'col') {
      grid.head.push(T('Neu', 'New'));
      grid.rows.forEach(row => row.push(''));
    } else if (action === 'apply') {
      pushUndo();
      gridToSlide(slide, schema, grid);
      closeModal();
      markDirty();
      show(S.index, 0, false);
      return;
    } else return;
    draw();
  });
}

/* Table slides: add/remove columns in every language variant ------------------------------------ */
function tableVariants(obj, key) {
  return [key, ...Object.keys(obj).filter(name => name.startsWith(`${key}@`))];
}

function addTableColumn(slide) {
  pushUndo();
  for (const key of tableVariants(slide, 'labels')) slide[key] = joinPipes([...splitPipes(slide[key]), T('Neue Spalte', 'New column')]);
  if (!slide.labels) slide.labels = joinPipes([T('Kriterium', 'Criterion'), T('Neue Spalte', 'New column')]);
  for (const item of slide.items || []) for (const key of tableVariants(item, 'values')) item[key] = joinPipes([...splitPipes(item[key]), '–']);
  markDirty();
  show(S.index, 0, false);
}

function removeTableColumn(slide, j) {
  pushUndo();
  for (const key of tableVariants(slide, 'labels')) {
    const list = splitPipes(slide[key]);
    list.splice(j, 1);
    slide[key] = joinPipes(list);
  }
  for (const item of slide.items || []) {
    for (const key of tableVariants(item, 'values')) {
      const list = splitPipes(item[key]);
      list.splice(j - 1, 1);
      item[key] = joinPipes(list);
    }
  }
  const highlight = Number(slide.highlight);
  if (highlight === j) delete slide.highlight;
  else if (highlight > j) slide.highlight = String(highlight - 1);
  markDirty();
  show(S.index, 0, false);
}

function addTableRow(slide) {
  pushUndo();
  const cols = Math.max(splitPipes(slide.labels).length - 1, 1);
  const items = Array.isArray(slide.items) ? slide.items : (slide.items = []);
  items.push({ title: T('Neue Zeile', 'New row'), values: joinPipes(Array.from({ length: cols }, () => '–')) });
  markDirty();
  show(S.index, 0, false);
}

/* Mini tables in the element layer */
function patchMiniTable(key, change) {
  pushUndo();
  patchCustom(DECK.slides[S.index], key, change, 'data-e');
  markDirty();
  show(S.index, 0, false);
}

function decorateTables(el) {
  const slide = DECK.slides[S.index];
  const table = el.querySelector('.kn-table');
  if (table && slide.layout === 'table') {
    table.style.position = 'relative';
    table.querySelectorAll('.kn-tb-row.is-head .kn-tb-head').forEach((head, j) => {
      if (j === 0) return;
      head.style.position = 'relative';
      head.insertAdjacentHTML('beforeend', `<button type="button" class="kn-ed-del" data-ui data-tbl="delcol:${j}" title="${esc(T('Spalte löschen', 'Delete column'))}">${icon('close')}</button>`);
    });
    table.insertAdjacentHTML('beforeend', `<button type="button" class="kn-tb-add is-col" data-ui data-tbl="col">${icon('add')}${esc(T('Spalte', 'Column'))}</button><button type="button" class="kn-tb-add is-row" data-ui data-tbl="row">${icon('add')}${esc(T('Zeile', 'Row'))}</button>`);
  }
  el.querySelectorAll('.kn-layer > table.kn-mtable').forEach(mini => {
    const key = mini.dataset.e;
    const layer = mini.parentElement.getBoundingClientRect();
    const rect = mini.getBoundingClientRect();
    const scale = UI.scale || 1;
    mini.insertAdjacentHTML('afterend', `<span class="kn-mtable-tools" data-ui style="left:${Math.round((rect.left - layer.left) / scale)}px;top:${Math.round((rect.bottom - layer.top) / scale + 8)}px"><button type="button" class="kn-tb-add" data-tbl="mrow:${key}">${icon('add')}${esc(T('Zeile', 'Row'))}</button><button type="button" class="kn-tb-add" data-tbl="mcol:${key}">${icon('add')}${esc(T('Spalte', 'Column'))}</button></span>`);
  });
}

function onTableTool(button) {
  const slide = DECK.slides[S.index];
  const [action, arg] = button.dataset.tbl.split(':');
  if (action === 'col') addTableColumn(slide);
  else if (action === 'row') addTableRow(slide);
  else if (action === 'delcol') removeTableColumn(slide, Number(arg));
  else if (action === 'mrow')
    patchMiniTable(arg, table => {
      const body = table.tBodies[0] || table;
      const last = body.rows[body.rows.length - 1];
      const row = last ? last.cloneNode(true) : document.createElement('tr');
      row.querySelectorAll('td').forEach(cell => (cell.textContent = '–'));
      body.appendChild(row);
    });
  else if (action === 'mcol')
    patchMiniTable(arg, table => {
      Array.from(table.rows).forEach((row, i) => {
        const cell = document.createElement(i === 0 && table.tHead ? 'th' : 'td');
        cell.textContent = i === 0 && table.tHead ? T('Neu', 'New') : '–';
        row.appendChild(cell);
      });
    });
}

