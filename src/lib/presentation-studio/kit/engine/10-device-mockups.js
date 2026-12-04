/* Device mockups: screenshots in a MacBook, tablet and phone, 1–3 devices, floating gently. */
const DEVICE_KINDS = ['laptop', 'tablet', 'phone'];
// Top-left corner and width (px) of each device on the stage, per combination.
const MOCKUP_SPOTS = {
  laptop: [[0, 86, 1040]],
  'laptop-phone': [[0, 90, 900], [790, 300, 220]],
  tablet: [[20, 16, 1000]],
  'tablet-phone': [[0, 60, 820], [790, 320, 220]],
  phone: [[355, 58, 330]],
  'phone-phone': [[190, 150, 290], [560, 50, 290]],
  'laptop-tablet-phone': [[140, 60, 760], [0, 420, 420], [850, 400, 170]],
  'phone-phone-phone': [[380, 8, 240], [695, 0, 240], [1010, 8, 240]],
};

/** Grey sample interface for empty screens, so a template never shows a black hole. */
function deviceSkeleton(kind) {
  if (kind === 'phone') return '<div class="kn-skel is-phone" aria-hidden="true"><i class="kn-skel-bar"></i><i class="kn-skel-title"></i><i class="kn-skel-title is-short"></i><i class="kn-skel-btn"></i><i class="kn-skel-row"></i><i class="kn-skel-row"></i><i class="kn-skel-row"></i></div>';
  return '<div class="kn-skel is-desktop" aria-hidden="true"><i class="kn-skel-bar"></i><div class="kn-skel-body"><i class="kn-skel-side"></i><div class="kn-skel-main"><i class="kn-skel-title"></i><div class="kn-skel-cards"><i></i><i></i><i></i></div><i class="kn-skel-row"></i><i class="kn-skel-row"></i><i class="kn-skel-row"></i></div></div></div>';
}

/** One device frame; the screen is the image field (or the sample interface while empty). */
function deviceFrame(kind, item, i, r, o = {}) {
  const screen = resolveMedia(item.image, r.assets) || r.edit ? r.media(`items.${i}.image`, item.image, { cls: 'kn-dev-shot', alt: item.caption || '' }) : deviceSkeleton(kind);
  const style = `--w:${o.width}px${o.delay ? `;--float-delay:${o.delay}s` : ''}`;
  const float = o.float ? ' kn-float' : '';
  if (kind === 'laptop') return `<div class="kn-laptop${float}" style="${style}"><div class="kn-laptop-lid"><div class="kn-laptop-screen">${screen}</div></div><div class="kn-laptop-base"></div></div>`;
  if (kind === 'tablet') return `<div class="kn-tablet${float}" style="${style}"><div class="kn-tablet-screen">${screen}</div></div>`;
  return `<div class="kn-handset${float}" style="${style}"><div class="kn-handset-screen">${screen}<i class="kn-handset-island"></i></div></div>`;
}

defineLayout('mockup', {
  render(s, r) {
    const items = (s.items || []).slice(0, 3);
    const kindOf = item => (DEVICE_KINDS.includes(String(item.device).toLowerCase()) ? String(item.device).toLowerCase() : 'laptop');
    // Big screens first, so "phone + laptop" and "laptop + phone" share one arrangement.
    let order = items.map((_, i) => i).sort((a, b) => DEVICE_KINDS.indexOf(kindOf(items[a])) - DEVICE_KINDS.indexOf(kindOf(items[b])));
    let combo = order.map(i => kindOf(items[i])).join('-');
    if (!MOCKUP_SPOTS[combo]) [combo, order] = ['laptop', [0]];
    const float = !/^(no|nein|off|aus|false|0)$/i.test(String(s.float ?? '').trim());
    const wide = combo === 'phone-phone-phone';
    const slots = MOCKUP_SPOTS[combo]
      .map(([x, y, width], k) => {
        const i = order[k];
        const item = items[i] || {};
        const caption = wide && (r.has(item.caption) || r.edit) ? r.t('figcaption', '', `items.${i}.caption`, item.caption, { ph: L('ph.caption') }) : '';
        return `<figure class="kn-mockup-slot" data-item="items.${i}" style="left:${x}px;top:${y}px"${r.attrs({ at: 0, d: 260 + k * 180, fx: k ? 'up' : 'fade' })}>${deviceFrame(combo.split('-')[k], item, i, r, { width, float, delay: -k * 1.7 })}${caption}</figure>`;
      })
      .join('');
    const caption = wide && !r.has(s.caption) ? '' : r.t('p', 'kn-phases-caption', 'caption', s.caption, { at: 0, d: 520, ph: L('ph.caption') });
    const text = `<div class="L-mockup-text">${r.heading()}${chipsRow(s, r, { d: 420 })}${caption}</div>`;
    const side = String(s.side).toLowerCase() === 'left' ? ' is-left' : '';
    return `<div class="L-mockup is-${combo}${wide ? ' is-wide' : side}">${text}<div class="kn-mockup-stage" data-list="items">${slots}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Produkt', title: 'Ein Portal. Jedes Gerät.', lead: 'Kunden starten am Schreibtisch und verfolgen den Status unterwegs.', items: [{ device: 'laptop', image: 'Screenshot der Web-Anwendung' }, { device: 'phone', image: 'Screenshot der mobilen Ansicht' }] }),
});

