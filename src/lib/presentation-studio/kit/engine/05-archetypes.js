/* Archetypes: typical company slides (charts, comparisons, journeys, text) at keynote quality. */
const CHART_COLORS = [1, 2, 3, 4, 5, 6].map(i => `var(--kn-chart-${i})`);
const pipes = value => String(value ?? '').split(/\s*\|\s*/).map(part => part.trim()).filter(part => part !== '');
const numOf = (value, lang) => parseNum(value, lang)?.value ?? 0;
const f1 = value => Number(value).toFixed(1);

/** Round axis bounds and step for 4–6 grid lines. */
function niceScale(max, min = 0) {
  const span = max - Math.min(min, 0) || 1;
  const raw = span / 4;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(f => f * mag).find(s => s >= raw) || raw;
  return { top: Math.ceil(max / step) * step || step, bottom: Math.min(0, Math.floor(min / step) * step), step };
}

/** Catmull-Rom points to a smooth cubic Bézier path. */
function smoothPath(points, tension = 0.18) {
  if (points.length < 2) return '';
  let d = `M${f1(points[0][0])},${f1(points[0][1])}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] || points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) * tension, p1[1] + (p2[1] - p0[1]) * tension];
    const c2 = [p2[0] - (p3[0] - p1[0]) * tension, p2[1] - (p3[1] - p1[1]) * tension];
    d += ` C${f1(c1[0])},${f1(c1[1])} ${f1(c2[0])},${f1(c2[1])} ${f1(p2[0])},${f1(p2[1])}`;
  }
  return d;
}

const formatAxis = (value, lang) => formatNum(value, Number.isInteger(value) ? 0 : 1, lang);

/** Table cell value → check, dash, partial or text. */
function cellMark(value) {
  const text = String(value ?? '').trim();
  if (/^(ja|yes|✓|✔|true|x?ok)$/i.test(text)) return { cls: 'is-yes', html: icon('check') };
  if (/^(nein|no|–|-|—|✗|✕|false|x)$/i.test(text)) return { cls: 'is-no', html: icon('remove') };
  if (/^(teilweise|partial|partly|~|\(✓\)|bedingt)$/i.test(text)) return { cls: 'is-part', html: icon('pending') };
  if (/^(grün|gruen|green|ok|im plan|on track)$/i.test(text)) return { cls: 'is-g', html: '<i class="kn-light"></i>' };
  if (/^(gelb|amber|yellow|achtung|at risk)$/i.test(text)) return { cls: 'is-a', html: '<i class="kn-light"></i>' };
  if (/^(rot|red|kritisch|critical|off track)$/i.test(text)) return { cls: 'is-r', html: '<i class="kn-light"></i>' };
  return null;
}

/* columns ------------------------------------------------------------------------------------ */
defineLayout('columns', {
  render(s, r, ctx) {
    const items = (s.items || []).slice(0, 12);
    const values = items.map(item => numOf(item.value, ctx.lang));
    const target = r.has(s.target) ? numOf(s.target, ctx.lang) : null;
    const { top } = niceScale(Math.max(...values, target ?? 0, 1));
    const highlight = Number(s.highlight) - 1;
    const columns = items
      .map((item, i) => {
        const [labelKey, label] = fieldOf(item, ['label', 'title']);
        const h = clamp(values[i] / top, 0, 1).toFixed(3);
        return `<div class="kn-col${i === highlight ? ' is-hi' : ''}" data-item="items.${i}"${r.attrs({ ...itemBuild(r, i, 260, 90), style: `--h:${h}` })}><div class="kn-col-track">${r.t('b', 'kn-col-value kn-count', `items.${i}.value`, item.value, { ph: '0' })}<i class="kn-col-bar"></i></div>${r.t('span', 'kn-col-label', `items.${i}.${labelKey}`, label, { ph: L('ph.label') })}</div>`;
      })
      .join('');
    const targetLine = target !== null
      ? `<div class="kn-col-target" data-el="target" style="--t:${clamp(target / top, 0, 1).toFixed(3)}"${r.attrs({ at: 0, d: 1000, fx: 'fade' })}>${r.t('span', '', 'targetlabel', s.targetlabel || `${L('target')} ${s.target}`)}</div>`
      : '';
    return `<div class="L-columns"><div class="L-chart-text">${r.heading()}${r.t('p', 'kn-unit', 'unit', s.unit, { at: 0, d: 400, ph: L('ph.unit') })}${r.t('p', 'L-chart-source', 'source', s.source, { at: 0, d: 500, ph: L('ph.source') })}</div><div class="kn-colchart" style="--n:${Math.max(items.length, 1)}" data-list="items">${columns}${targetLine}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Entwicklung', title: 'Stetiges Wachstum.', subtitle: 'Fünf Jahre im Überblick.', unit: 'Umsatz in Mio. €', items: [{ label: '2021', value: '12' }, { label: '2022', value: '15' }, { label: '2023', value: '19' }, { label: '2024', value: '24' }, { label: '2025', value: '31' }], highlight: 5, target: '28', targetlabel: 'Ziel 2025', source: 'Beispieldaten' }),
});

/* line --------------------------------------------------------------------------------------- */
defineLayout('line', {
  mode: 'step',
  render(s, r, ctx) {
    const labels = pipes(s.labels);
    const series = (s.items || []).slice(0, 4).map(item => ({ item, values: pipes(item.values).map(v => numOf(v, ctx.lang)) }));
    const n = Math.max(labels.length, ...series.map(entry => entry.values.length), 2);
    const all = series.flatMap(entry => entry.values);
    const { top, bottom, step } = niceScale(Math.max(...all, 1), Math.min(...all, 0));
    const W = 1630;
    const H = 470;
    const pad = { l: 96, r: 150, t: 24, b: 56 };
    const x = i => pad.l + (i * (W - pad.l - pad.r)) / (n - 1);
    const y = v => pad.t + (1 - (v - bottom) / (top - bottom || 1)) * (H - pad.t - pad.b);
    const highlight = clamp((Number(s.highlight) || 1) - 1, 0, Math.max(series.length - 1, 0));
    let grid = '';
    let axis = '';
    for (let v = bottom; v <= top + step / 2; v += step) {
      grid += `<line class="kn-grid-line" x1="${pad.l}" x2="${W - pad.r}" y1="${f1(y(v))}" y2="${f1(y(v))}"/>`;
      axis += `<span class="kn-axis-y" style="top:${f1(y(v))}px">${esc(formatAxis(v, ctx.lang))}</span>`;
    }
    const xLabels = labels.map((label, i) => `<span class="kn-axis-x" style="left:${f1(x(i))}px" data-f="labels|${i}">${esc(label)}</span>`).join('');
    const gradient = `kn-lg-${r.seq}`;
    const paths = series
      .map((entry, i) => {
        const points = entry.values.map((v, j) => [x(j), y(v)]);
        const color = CHART_COLORS[[1, 0, 2, 5][i] ?? i];
        const at = r.step ? i : 0;
        const delay = r.step ? 100 : 300 + i * 260;
        const area = i === highlight && points.length > 1 ? `<path class="kn-line-area" d="${smoothPath(points)} L${f1(points[points.length - 1][0])},${f1(y(bottom))} L${f1(points[0][0])},${f1(y(bottom))} Z" fill="url(#${gradient})"${r.attrs({ at, d: delay + 600, fx: 'fade' })}/>` : '';
        const dots = points.map((p, j) => `<circle cx="${f1(p[0])}" cy="${f1(p[1])}" r="${i === highlight ? 7 : 5}" style="--i:${j}"/>`).join('');
        return `${area}<g class="kn-line-stroke${i === highlight ? ' is-hi' : ''}" style="--c:${color}"${r.attrs({ at, d: delay, fx: 'draw' })}><path d="${smoothPath(points)}"/></g><g class="kn-line-dots${i === highlight ? ' is-hi' : ''}" style="--c:${color}"${r.attrs({ at, d: delay + 700, fx: 'fade' })}>${dots}</g>`;
      })
      .join('');
    const ends = series
      .map((entry, i) => {
        const last = entry.values.length - 1;
        if (last < 0) return '';
        const color = CHART_COLORS[[1, 0, 2, 5][i] ?? i];
        return `<span class="kn-line-end${i === highlight ? ' is-hi' : ''}" style="left:${f1(x(last) + 18)}px;top:${f1(y(entry.values[last]))}px;--c:${color}"${r.attrs({ at: r.step ? i : 0, d: (r.step ? 100 : 300 + i * 260) + 900, fx: 'fade' })}>${esc(pipes(entry.item.values)[last] || '')}${r.has(s.unit) ? ` <small>${esc(s.unit)}</small>` : ''}</span>`;
      })
      .join('');
    const legend = series
      .map((entry, i) => `<li data-item="items.${i}" style="--c:${CHART_COLORS[[1, 0, 2, 5][i] ?? i]}"${i === highlight ? ' class="is-hi"' : ''}>${r.t('span', '', `items.${i}.label`, entry.item.label || entry.item.title, { ph: L('ph.label') })}</li>`)
      .join('');
    return `<div class="L-line"><div class="L-line-head">${r.heading()}<ul class="kn-legend" data-list="items"${r.attrs({ at: 0, d: 400 })}>${legend}</ul></div><div class="kn-linechart" data-el="chart"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true"><defs><linearGradient id="${gradient}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--kn-accent);stop-opacity:.32"/><stop offset="1" style="stop-color:var(--kn-accent);stop-opacity:0"/></linearGradient></defs>${grid}${paths}</svg>${axis}${xLabels}${ends}</div>${r.t('p', 'kn-footnote', 'source', s.source, { at: 0, d: 700, ph: L('ph.source') })}</div>`;
  },
  sample: () => ({ eyebrow: 'Verlauf', title: 'Die Kurve zeigt nach oben.', subtitle: 'Und die Kosten bleiben flach.', labels: 'Q1 | Q2 | Q3 | Q4 | Q1 | Q2', unit: 'Mio. €', items: [{ label: 'Umsatz', values: '12 | 15 | 19 | 24 | 28 | 34' }, { label: 'Kosten', values: '10 | 11 | 12 | 13 | 13 | 14' }], source: 'Beispieldaten' }),
});

/* donut -------------------------------------------------------------------------------------- */
defineLayout('donut', {
  render(s, r, ctx) {
    const items = (s.items || []).slice(0, 6);
    const values = items.map(item => Math.max(0, numOf(item.value, ctx.lang)));
    const sum = values.reduce((a, b) => a + b, 0) || 1;
    const highlight = Number(s.highlight) - 1;
    const gap = items.length > 1 ? 0.006 : 0;
    let offset = 0;
    const segments = items
      .map((_, i) => {
        const f = values[i] / sum;
        const seg = `<circle class="kn-donut-seg${i === highlight ? ' is-hi' : ''}" cx="240" cy="240" r="190" pathLength="1" style="--f:${Math.max(f - gap, 0.001).toFixed(4)};--o:${offset.toFixed(4)};--c:${CHART_COLORS[i]};--d:${300 + i * 170}ms"/>`;
        offset += f;
        return seg;
      })
      .join('');
    const legend = items
      .map((item, i) => {
        const [labelKey, label] = fieldOf(item, ['label', 'title']);
        return `<li class="${i === highlight ? 'is-hi' : ''}" data-item="items.${i}" style="--c:${CHART_COLORS[i]}"${r.attrs(itemBuild(r, i, 500, 120))}><i></i>${r.t('span', 'kn-legend-label', `items.${i}.${labelKey}`, label, { ph: L('ph.label') })}${r.t('b', 'kn-legend-value', `items.${i}.value`, item.value, { ph: '0' })}<em>${Math.round((values[i] / sum) * 100)} %</em></li>`;
      })
      .join('');
    const center = r.has(s.center) ? s.center : `${formatNum(sum, Number.isInteger(sum) ? 0 : 1, ctx.lang)}${r.has(s.unit) ? ` ${s.unit}` : ''}`;
    return `<div class="L-donut"><div class="L-donut-text">${r.heading()}<ul class="kn-donut-legend" data-list="items">${legend}</ul>${r.t('p', 'L-chart-source', 'source', s.source, { at: 0, d: 800, ph: L('ph.source') })}</div><div class="kn-donut" data-el="chart"${r.attrs({ at: 0, fx: 'none' })}><svg viewBox="0 0 480 480" aria-hidden="true"><circle class="kn-donut-track" cx="240" cy="240" r="190"/>${segments}</svg><div class="kn-donut-center">${r.t('b', 'kn-count', 'center', center)}${r.t('span', '', 'centerlabel', s.centerlabel, { ph: L('ph.label') })}</div></div></div>`;
  },
  sample: () => ({ eyebrow: 'Verteilung', title: 'Woher der Umsatz kommt.', subtitle: 'Drei Bereiche tragen 80 Prozent.', items: [{ label: 'Handel', value: '42' }, { label: 'Industrie', value: '24' }, { label: 'Öffentliche Hand', value: '14' }, { label: 'Sonstige', value: '20' }], highlight: 1, center: '100 %', centerlabel: 'Umsatz 2025', source: 'Beispieldaten' }),
});

/* matrix ------------------------------------------------------------------------------------- */
defineLayout('matrix', {
  render(s, r) {
    const quads = (s.items || []).slice(0, 4);
    const highlight = Number(s.highlight) - 1;
    const cells = [0, 1, 2, 3]
      .map(i => {
        const item = quads[i] || {};
        return `<div class="kn-quad${i === highlight ? ' is-hi' : ''}" data-item="items.${i}"${r.attrs(itemBuild(r, i, 300, 120))}>${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div>`;
      })
      .join('');
    const dots = (s.dots || [])
      .map((dot, i) => `<div class="kn-mdot" data-item="dots.${i}" style="left:${clamp(Number(dot.x) || 50, 0, 100)}%;bottom:${clamp(Number(dot.y) || 50, 0, 100)}%"${r.attrs({ at: r.step ? 4 + i : 0, d: r.step ? 0 : 900 + i * 110, fx: 'pop' })}><i></i>${r.t('span', '', `dots.${i}.label`, dot.label || dot.title, { ph: L('ph.label') })}</div>`)
      .join('');
    return `<div class="L-matrix"><div class="L-matrix-text">${r.heading()}</div><div class="kn-matrix" data-el="chart"><div class="kn-matrix-grid" data-list="items">${cells}</div><div class="kn-matrix-dots" data-list="dots">${dots}</div><div class="kn-matrix-y">${r.t('span', '', 'yaxis', s.yaxis, { ph: L('ph.axis') })}</div><div class="kn-matrix-x">${r.t('span', '', 'xaxis', s.xaxis, { ph: L('ph.axis') })}</div></div></div>`;
  },
  sample: () => ({ eyebrow: 'Priorisierung', title: 'Wo wir anfangen.', subtitle: 'Wirkung vor Aufwand.', yaxis: 'Wirkung', xaxis: 'Aufwand', items: [{ title: 'Quick Wins', text: 'Hohe Wirkung, wenig Aufwand – sofort starten.' }, { title: 'Große Vorhaben', text: 'Hohe Wirkung, hoher Aufwand – gut planen.' }, { title: 'Nebenbei', text: 'Wenig Wirkung, wenig Aufwand.' }, { title: 'Vermeiden', text: 'Wenig Wirkung, hoher Aufwand.' }], highlight: 1, dots: [{ label: 'Projekt A', x: 22, y: 82 }, { label: 'Projekt B', x: 70, y: 74 }] }),
});

/* funnel ------------------------------------------------------------------------------------- */
defineLayout('funnel', {
  mode: 'step',
  render(s, r, ctx) {
    const items = (s.items || []).slice(0, 6);
    const n = Math.max(items.length, 1);
    const values = items.map(item => numOf(item.value, ctx.lang));
    const width = i => 100 - (i * 58) / Math.max(n - 1, 1);
    const stages = items
      .map((item, i) => {
        const w = width(i);
        const next = i < n - 1 ? width(i + 1) : w - 6;
        const inset = (((w - next) / 2) / w) * 100;
        const rate = i > 0 && values[i - 1] ? `<span class="kn-fun-rate" data-ui>${Math.round((values[i] / values[i - 1]) * 100)} %</span>` : '';
        const [labelKey, label] = fieldOf(item, ['label', 'title']);
        return `<div class="kn-fun-stage" data-item="items.${i}" style="--w:${f1(w)}%;--in:${f1(inset)}%;--i:${i}"${r.attrs(itemBuild(r, i, 250, 140))}><div class="kn-fun-track"><div class="kn-fun-band"><div>${r.t('span', 'kn-fun-label', `items.${i}.${labelKey}`, label, { ph: L('ph.label') })}${r.t('p', 'kn-fun-text', `items.${i}.text`, item.text)}</div>${r.t('b', 'kn-fun-value kn-count', `items.${i}.value`, item.value, { ph: '0' })}</div></div>${rate}</div>`;
      })
      .join('');
    return `<div class="L-funnel"><div class="L-funnel-text">${r.heading()}${r.t('p', 'L-chart-source', 'source', s.source, { at: 0, d: 600, ph: L('ph.source') })}</div><div class="kn-funnel" data-list="items">${stages}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Vertrieb', title: 'Vom Interesse zum Auftrag.', subtitle: 'Wo wir Kunden verlieren.', items: [{ label: 'Anfragen', value: '1.200', text: 'Web, Messen, Empfehlungen' }, { label: 'Erstgespräche', value: '480' }, { label: 'Angebote', value: '210' }, { label: 'Aufträge', value: '96' }], source: 'Beispieldaten' }),
});

/* journey ------------------------------------------------------------------------------------ */
defineLayout('journey', {
  render(s, r) {
    const items = (s.items || []).slice(0, 6);
    const n = Math.max(items.length, 1);
    const W = 1630;
    const gap = 22;
    const colW = (W - gap * (n - 1)) / n;
    const cx = i => i * (colW + gap) + colW / 2;
    const score = item => clamp(Number(String(item.score ?? 0).replace(',', '.')) || 0, -2, 2);
    const cy = item => 90 - score(item) * 34;
    const points = items.map((item, i) => [cx(i), cy(item)]);
    const dots = items.map((item, i) => `<circle class="${score(item) <= -1 ? 'is-low' : score(item) >= 1 ? 'is-high' : ''}" cx="${f1(cx(i))}" cy="${f1(cy(item))}" r="11" style="--i:${i}"/>`).join('');
    const stages = items
      .map((item, i) => {
        const pain = score(item) <= -1;
        return `<div class="kn-jr-stage${pain ? ' is-pain' : ''}" data-item="items.${i}"${r.attrs(itemBuild(r, i, 250, 130))}><header><span class="kn-jr-num">${pad(i + 1)}</span>${r.t('b', '', `items.${i}.stage`, item.stage, { ph: L('ph.stage') })}</header><div class="kn-jr-card">${item.icon ? `<span class="kn-icon-tile">${iconAt(item.icon, `items.${i}.icon`)}</span>` : ''}${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}${pain ? `<span class="kn-badge is-amber">${esc(L('pain'))}</span>` : ''}</div></div>`;
      })
      .join('');
    return `<div class="L-journey">${r.heading()}<div class="kn-journey" style="--n:${n}"><svg class="kn-jr-curve" viewBox="0 0 ${W} 180" width="${W}" height="180" data-el="curve" aria-hidden="true"><line class="kn-jr-mid" x1="0" x2="${W}" y1="90" y2="90"/><g class="kn-jr-line"${r.attrs({ at: 0, d: 500, fx: 'draw' })}><path d="${smoothPath(points, 0.22)}"/></g><g class="kn-jr-dots"${r.attrs({ at: 0, d: 900, fx: 'fade' })}>${dots}</g></svg><span class="kn-jr-axis is-up">${esc(L('mood.good'))}</span><span class="kn-jr-axis is-down">${esc(L('mood.bad'))}</span><div class="kn-jr-stages" data-list="items">${stages}</div></div></div>`;
  },
  sample: () => ({ eyebrow: 'Customer Journey', title: 'Fünf Momente entscheiden.', subtitle: 'Einer davon tut weh.', items: [{ stage: 'Entdecken', icon: 'search', title: 'Sucht eine Lösung', text: 'Empfehlung, Suche, Messe', score: 1 }, { stage: 'Anfragen', icon: 'mail', title: 'Füllt das Formular aus', text: 'Zu viele Pflichtfelder', score: -1 }, { stage: 'Beauftragen', icon: 'handshake', title: 'Erhält das Angebot', text: 'Klar und schnell', score: 1 }, { stage: 'Umsetzen', icon: 'tools', title: 'Termin vor Ort', text: 'Wartezeit auf Termin', score: -2 }, { stage: 'Nutzen', icon: 'verified', title: 'Bekommt den Bericht', text: 'Digital und verständlich', score: 2 }] }),
});

/* roadmap ------------------------------------------------------------------------------------ */
defineLayout('roadmap', {
  render(s, r) {
    const labels = pipes(s.labels);
    const n = Math.max(labels.length, 1);
    const items = (s.items || []).slice(0, 16);
    const lanes = [];
    items.forEach(item => {
      const lane = String(item.lane || '').trim() || '—';
      if (!lanes.includes(lane)) lanes.push(lane);
    });
    const header = labels.map((label, i) => `<span data-f="labels|${i}">${esc(label)}</span>`).join('');
    const rows = lanes
      .map((lane, li) => {
        const bars = items
          .map((item, i) => {
            if ((String(item.lane || '').trim() || '—') !== lane) return '';
            const from = clamp(Number(String(item.from ?? 1).replace(',', '.')) || 1, 1, n);
            const to = clamp(Number(String(item.to ?? from).replace(',', '.')) || from, from, n + 0.999);
            const left = ((from - 1) / n) * 100;
            const width = ((to - from + 1) / n) * 100;
            // "now" must not become .is-now: the engine sets that class on every element of the current build step.
            const toneName = String(item.tone).toLowerCase();
            const tone = ['done', 'now', 'next', 'risk'].includes(toneName) ? ` is-${toneName === 'now' ? 'ongoing' : toneName}` : '';
            return `<div class="kn-rm-bar${tone}" data-item="items.${i}" style="left:${f1(left)}%;width:calc(${f1(width)}% - 10px)"${r.attrs({ at: 0, d: 300 + i * 90, fx: 'grow' })}>${r.t('b', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('span', '', `items.${i}.text`, item.text)}</div>`;
          })
          .join('');
        return `<div class="kn-rm-row"${r.attrs({ at: r.step ? li : 0, d: r.step ? 0 : 150 + li * 80, fx: 'fade' })}><span class="kn-rm-lane">${esc(lane)}</span><div class="kn-rm-track">${bars}</div></div>`;
      })
      .join('');
    const today = r.has(s.today) ? clamp((Number(String(s.today).replace(',', '.')) - 1) / n, 0, 1) : null;
    const marker = today !== null ? `<div class="kn-rm-today" data-el="today" style="--x:${today.toFixed(4)}"${r.attrs({ at: 0, d: 1200, fx: 'fade' })}><span>${esc(s.todaylabel || L('today'))}</span></div>` : '';
    return `<div class="L-roadmap">${r.heading()}<div class="kn-roadmap" style="--n:${n}" data-list="items"><div class="kn-rm-head"><span></span><div>${header}</div></div><div class="kn-rm-body">${rows}${marker}</div></div></div>`;
  },
  sample: () => ({ eyebrow: 'Roadmap', title: 'Die nächsten vier Quartale.', subtitle: 'Drei Spuren, ein Ziel.', labels: 'Q1 | Q2 | Q3 | Q4', today: '1.6', items: [{ lane: 'Produkt', title: 'MVP', from: 1, to: 1, tone: 'done' }, { lane: 'Produkt', title: 'Pilot mit 3 Kunden', from: 2, to: 3, tone: 'now' }, { lane: 'Produkt', title: 'Rollout', from: 4, to: 4 }, { lane: 'Vertrieb', title: 'Partner gewinnen', from: 2, to: 4 }, { lane: 'Organisation', title: 'Team aufbauen', from: 1, to: 2, tone: 'done' }, { lane: 'Organisation', title: 'Schulungen', from: 3, to: 4, tone: 'next' }] }),
});

/* table -------------------------------------------------------------------------------------- */
defineLayout('table', {
  render(s, r) {
    const labels = pipes(s.labels);
    const columns = Math.max(labels.length - 1, 1);
    const highlight = Number(s.highlight);
    const head = labels.map((label, j) => `<div class="kn-tb-head${j === highlight ? ' is-hi' : ''}" data-f="labels|${j}">${esc(label)}${j === highlight && r.has(s.badge) ? `<span class="kn-badge is-solid" data-ui>${esc(s.badge)}</span>` : ''}</div>`).join('');
    const rows = (s.items || [])
      .slice(0, 9)
      .map((item, i) => {
        const values = pipes(item.values);
        const cells = Array.from({ length: columns }, (_, j) => {
          const value = values[j] ?? '';
          const mark = cellMark(value);
          return `<div class="kn-tb-cell${j + 1 === highlight ? ' is-hi' : ''}${mark ? ` ${mark.cls}` : ''}"${mark ? ` title="${esc(value)}"` : ` data-f="items.${i}.values|${j}"`}>${mark ? mark.html : fmt(value)}</div>`;
        }).join('');
        return `<div class="kn-tb-row" data-item="items.${i}"${r.attrs(itemBuild(r, i, 250, 80))}>${r.t('div', 'kn-tb-title', `items.${i}.title`, item.title, { ph: L('ph.item') })}${cells}</div>`;
      })
      .join('');
    return `<div class="L-table">${r.heading()}<div class="kn-table" style="--cols:${columns}" data-list="items"><div class="kn-tb-row is-head"${r.attrs({ at: 0, d: 150 })}>${head}</div>${rows}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Optionen im Vergleich', title: 'Eine Option erfüllt alles.', labels: 'Kriterium | Heute | Option A | Option B', highlight: 2, badge: 'Empfehlung', items: [{ title: 'Einheitliches Design', values: 'nein | ja | teilweise' }, { title: 'Ohne Installation', values: 'ja | ja | nein' }, { title: 'Offline nutzbar', values: 'teilweise | ja | ja' }, { title: 'Aufwand pro Folie', values: 'hoch | gering | mittel' }] }),
});

/* text --------------------------------------------------------------------------------------- */
defineLayout('text', {
  render(s, r) {
    const body = r.has(s.body) || r.edit
      ? `<div class="kn-prose" data-f="body" data-multi${r.has(s.body) ? '' : ' data-empty'}${r.attrs({ at: 0, d: 350 })}>${r.has(s.body) ? fmtProse(s.body) : `<p>${esc(L('ph.body'))}</p>`}</div>`
      : '';
    const facts = (s.items || []).slice(0, 4);
    let aside = '';
    if (facts.length) {
      aside = `<aside class="kn-facts" data-list="items">${facts.map((item, i) => `<div data-item="items.${i}"${r.attrs(itemBuild(r, i, 500, 120))}>${r.t('b', 'kn-count', `items.${i}.value`, item.value, { ph: '0' })}${r.t('span', '', `items.${i}.label`, item.label || item.title, { ph: L('ph.label') })}</div>`).join('')}</aside>`;
    } else if (r.has(s.quote) || r.edit) {
      aside = `<aside class="kn-pull"${r.attrs({ at: 0, d: 550 })}>${r.t('blockquote', '', 'quote', s.quote, { ph: L('ph.quote'), multi: true })}${r.t('span', '', 'source', s.source, { ph: L('ph.source') })}</aside>`;
    }
    return `<div class="L-text"><div class="L-text-main">${r.heading()}${body}</div>${aside}</div>`;
  },
  sample: () => ({ eyebrow: 'Hintergrund', title: 'Worum es geht.', subtitle: 'Die ganze Geschichte in drei Absätzen.', body: 'Erster Absatz: Was ist passiert? Hier darf es ausführlicher werden als auf anderen Folien – zum Beispiel für Berichte, Handouts oder Folien zum Nachlesen.\nZweiter Absatz: Warum ist das wichtig? Ein Absatz pro Gedanke, kurze Sätze, aktive Sprache.\nDritter Absatz: Was folgt daraus? Mit **Hervorhebungen** für die wichtigsten Begriffe.', items: [{ value: '3', label: 'Standorte' }, { value: '120', label: 'Beteiligte' }, { value: '9 Monate', label: 'Laufzeit' }] }),
});

/* summary ------------------------------------------------------------------------------------ */
defineLayout('summary', {
  render(s, r) {
    const points = (s.items || []).slice(0, 4);
    const kpis = (s.kpis || []).slice(0, 4);
    const list = `<ol class="kn-sum-points" data-list="items">${points.map((item, i) => `<li data-item="items.${i}"${r.attrs(itemBuild(r, i, 350, 120))}><span class="kn-sum-num">${item.icon ? iconAt(item.icon, `items.${i}.icon`) : pad(i + 1)}</span><div>${r.t('strong', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div></li>`).join('')}</ol>`;
    const strip = kpis.length || r.edit ? `<div class="kn-sum-kpis" data-list="kpis">${kpis.map((item, i) => `<div data-item="kpis.${i}"${r.attrs({ at: 0, d: 800 + i * 110 })}>${r.t('b', 'kn-count', `kpis.${i}.value`, item.value, { ph: '0' })}${r.t('span', '', `kpis.${i}.label`, item.label || item.title, { ph: L('ph.label') })}</div>`).join('')}</div>` : '';
    const recommendation = r.t('p', 'kn-callout kn-sum-rec', 'recommendation', s.recommendation, { at: 0, d: 1100, ph: L('ph.recommendation') });
    return `<div class="L-summary${strip ? ' has-kpis' : ''}"><div class="L-summary-main">${r.heading({ titleCls: 'kn-title kn-sum-title' })}${recommendation}</div>${list}${strip}</div>`;
  },
  sample: () => ({ eyebrow: 'Executive Summary', title: 'Wir sind im Plan.', subtitle: 'Und brauchen jetzt eine Entscheidung.', items: [{ title: 'Pilot abgeschlossen', text: 'Drei Standorte, alle Ziele erreicht.' }, { title: 'Kosten im Rahmen', text: '4 % unter Budget.' }, { title: 'Risiko Personal', text: 'Zwei Schlüsselrollen offen.' }], kpis: [{ value: '96 %', label: 'Zielerreichung' }, { value: '−4 %', label: 'vs. Budget' }, { value: '3', label: 'Standorte' }], recommendation: 'Wir empfehlen den Rollout auf alle Standorte ab Q3.' }),
});

/* swot --------------------------------------------------------------------------------------- */
defineLayout('swot', {
  render(s, r) {
    const quads = [
      ['strengths', 'S', L('swot.s')],
      ['weaknesses', 'W', L('swot.w')],
      ['opportunities', 'O', L('swot.o')],
      ['threats', 'T', L('swot.t')],
    ];
    const cells = quads
      .map(([key, letter, label], q) => {
        const list = (s[key] || []).slice(0, 5);
        return `<section class="kn-swot-q is-${letter.toLowerCase()}" data-el="${key}"${r.attrs({ at: r.step ? q : 0, d: r.step ? 0 : 200 + q * 140 })}><span class="kn-swot-letter" aria-hidden="true">${letter}</span><h3>${esc(label)}</h3><ul class="kn-checklist" data-list="${key}">${list.map((item, i) => `<li data-item="${key}.${i}">${icon(q < 2 ? (q === 0 ? 'add' : 'remove') : q === 2 ? 'trend' : 'warning')}${r.t('span', '', `${key}.${i}.title`, item.title, { ph: L('ph.item') })}</li>`).join('')}</ul></section>`;
      })
      .join('');
    return `<div class="L-swot"><div class="L-swot-head">${r.heading()}</div><div class="kn-swot">${cells}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Standortbestimmung', title: 'Stark im Kern.', subtitle: 'Verwundbar am Rand.', strengths: [{ title: 'Marke und Vertrauen' }, { title: 'Fachliche Tiefe' }], weaknesses: [{ title: 'Langsame Prozesse' }, { title: 'Wenig Daten-Know-how' }], opportunities: [{ title: 'Neue Regulierung' }, { title: 'Digitale Services' }], threats: [{ title: 'Neue Wettbewerber' }, { title: 'Fachkräftemangel' }] }),
});

/* pyramid ------------------------------------------------------------------------------------ */
defineLayout('pyramid', {
  mode: 'step',
  render(s, r) {
    const items = (s.items || []).slice(0, 5);
    const n = Math.max(items.length, 1);
    const W = 720;
    const H = 560;
    const gap = 10;
    const h = (H - gap * (n - 1)) / n;
    const widthAt = yy => (W * yy) / H;
    const polys = items
      .map((_, i) => {
        const y0 = i * (h + gap);
        const y1 = y0 + h;
        const w0 = widthAt(y0) / 2;
        const w1 = widthAt(y1) / 2;
        const c = W / 2;
        return `<polygon points="${f1(c - w0)},${f1(y0)} ${f1(c + w0)},${f1(y0)} ${f1(c + w1)},${f1(y1)} ${f1(c - w1)},${f1(y1)}" style="--c:${CHART_COLORS[Math.min(i, 5)]}"${r.attrs({ at: r.step ? n - 1 - i : 0, d: r.step ? 0 : 200 + (n - 1 - i) * 150, fx: 'fade' })}/>`;
      })
      .join('');
    const labels = items
      .map((item, i) => {
        const yMid = i * (h + gap) + h / 2;
        return `<div class="kn-pyr-label" data-item="items.${i}" style="top:${f1(yMid)}px;--x:${f1(W / 2 + widthAt(yMid) / 2 + 30)}px"${r.attrs({ at: r.step ? n - 1 - i : 0, d: r.step ? 150 : 350 + (n - 1 - i) * 150, fx: 'left' })}><i></i><div>${r.t('b', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('span', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div></div>`;
      })
      .join('');
    return `<div class="L-pyramid"><div class="L-pyramid-text">${r.heading()}</div><div class="kn-pyramid" data-list="items"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true">${polys}</svg>${labels}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Aufbau', title: 'Alles baut aufeinander auf.', subtitle: 'Von unten nach oben.', items: [{ title: 'Vision', text: 'Wohin wir wollen' }, { title: 'Strategie', text: 'Wie wir dahin kommen' }, { title: 'Prozesse', text: 'Was wir täglich tun' }, { title: 'Daten', text: 'Worauf alles beruht' }] }),
});

/* kpi ---------------------------------------------------------------------------------------- */
function sparkline(values, seq, delay = 0) {
  if (values.length < 2) return '';
  const W = 300;
  const H = 70;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const pts = values.map((v, i) => [(i * W) / (values.length - 1), H - 6 - ((v - min) / (max - min || 1)) * (H - 12)]);
  const d = smoothPath(pts, 0.2);
  return `<svg class="kn-spark" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="kn-sp-${seq}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--kn-accent);stop-opacity:.28"/><stop offset="1" style="stop-color:var(--kn-accent);stop-opacity:0"/></linearGradient></defs><path class="kn-spark-area" d="${d} L${W},${H} L0,${H} Z" fill="url(#kn-sp-${seq})"/><g class="kn-spark-line" data-at="0" data-fx="draw" style="--d:${delay}ms"><path d="${d}"/></g></svg>`;
}

defineLayout('kpi', {
  render(s, r, ctx) {
    const items = (s.items || []).slice(0, 6);
    const n = items.length;
    const cols = Number(s.columns) || (n <= 4 ? Math.max(n, 1) : 3);
    const tiles = items
      .map((item, i) => {
        const delta = String(item.delta ?? '').trim();
        const tone = item.tone ? String(item.tone).toLowerCase() : /^[−-]|▼/.test(delta) ? 'down' : delta ? 'up' : '';
        const trend = pipes(item.trend).map(v => numOf(v, ctx.lang));
        const spark = trend.length > 1 ? sparkline(trend, `${r.seq}-${i}`, 600 + i * 120) : '';
        return `<article class="kn-kpi" data-item="items.${i}"${r.attrs(itemBuild(r, i, 250, 120))}>${r.t('span', 'kn-kpi-label', `items.${i}.label`, item.label || item.title, { ph: L('ph.label') })}${r.t('b', 'kn-kpi-value kn-count', `items.${i}.value`, item.value, { ph: '0' })}<div class="kn-kpi-meta">${delta || r.edit ? `<span class="kn-kpi-delta${tone ? ` is-${tone}` : ''}">${tone === 'down' ? icon('trendDown') : tone === 'up' ? icon('trend') : ''}${r.t('span', '', `items.${i}.delta`, item.delta, { ph: '+0 %' })}</span>` : ''}${r.t('span', 'kn-kpi-note', `items.${i}.note`, item.note, { ph: L('ph.note') })}</div>${spark ? `<div class="kn-kpi-spark">${spark}</div>` : ''}</article>`;
      })
      .join('');
    return `<div class="L-kpi">${r.heading()}<div class="kn-kpis" style="--cols:${cols}" data-list="items">${tiles}</div>${r.t('p', 'kn-footnote', 'source', s.source, { at: 0, d: 800, ph: L('ph.source') })}</div>`;
  },
  sample: () => ({ eyebrow: 'Dashboard', title: 'Das Quartal auf einen Blick.', items: [{ label: 'Umsatz', value: '4,2 Mio. €', delta: '+12 %', note: 'vs. Vorjahr', trend: '3 | 3,4 | 3,2 | 3,8 | 4 | 4,2' }, { label: 'Neukunden', value: '38', delta: '+6', note: 'vs. Q2', trend: '20 | 24 | 29 | 27 | 33 | 38' }, { label: 'Durchlaufzeit', value: '9 Tage', delta: '−3 Tage', tone: 'up', note: 'schneller', trend: '14 | 13 | 12 | 11 | 10 | 9' }, { label: 'Zufriedenheit', value: '4,6', delta: '+0,2', note: 'von 5', trend: '4,1 | 4,2 | 4,4 | 4,3 | 4,5 | 4,6' }], source: 'Beispieldaten' }),
});

/* options ------------------------------------------------------------------------------------ */
defineLayout('options', {
  render(s, r) {
    const items = (s.items || []).slice(0, 4);
    const highlight = Number(s.highlight) - 1;
    const cards = items
      .map((item, i) => {
        const features = pipes(item.features);
        const hi = i === highlight;
        return `<article class="kn-card kn-option${hi ? ' is-accent is-pick' : ''}" data-item="items.${i}"${r.attrs(itemBuild(r, i, 260, 130))}>${hi ? `<span class="kn-badge is-solid kn-option-badge">${esc(s.badge || L('recommended'))}</span>` : ''}${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('b', 'kn-option-value', `items.${i}.value`, item.value, { ph: '—' })}${r.t('p', '', `items.${i}.text`, item.text, { ph: L('ph.text') })}<ul class="kn-checklist">${features.map((feature, j) => `<li>${icon('check')}<span data-f="items.${i}.features|${j}">${fmt(feature)}</span></li>`).join('')}</ul></article>`;
      })
      .join('');
    return `<div class="L-options">${r.heading()}<div class="kn-options" style="--cols:${Math.max(items.length, 1)}" data-list="items">${cards}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Entscheidung', title: 'Drei Wege.', subtitle: 'Einer passt am besten.', highlight: 2, items: [{ title: 'Minimal', value: 'ca. 3 Monate', text: 'Nur das Nötigste.', features: 'Ein Standort | Bestehende Tools' }, { title: 'Ausgewogen', value: 'ca. 6 Monate', text: 'Schnell sichtbarer Nutzen.', features: 'Drei Standorte | Neue Plattform | Schulung' }, { title: 'Umfassend', value: 'ca. 12 Monate', text: 'Alles auf einmal.', features: 'Alle Standorte | Neue Plattform | Neue Prozesse' }] }),
});

