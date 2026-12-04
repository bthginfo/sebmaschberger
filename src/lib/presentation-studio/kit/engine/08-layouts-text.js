/* Text layouts: text page (1–3 columns, with or without headline), text columns, big text, Q&A, letter. */
const hasHeading = (s, r) => r.edit || ['eyebrow', 'title', 'subtitle', 'lead'].some(key => r.has(s[key]));

/* prose -------------------------------------------------------------------------------------- */
defineLayout('prose', {
  render(s, r) {
    const body = String(s.body || '');
    const cols = clamp(Number(s.columns) || (body.length > 520 ? 2 : 1), 1, 3);
    const side = /^(side|left|links|seite)$/i.test(String(s.headline || '').trim());
    const head = !/^(none|no|nein|aus|off)$/i.test(String(s.headline || '').trim()) && hasHeading(s, r);
    const aside = r.has(s.aside) || r.has(s.asidetitle) ? `<aside class="kn-prose-aside"${r.attrs({ at: 0, d: 650, fx: 'right' })}>${r.t('p', 'kn-prose-aside-title', 'asidetitle', s.asidetitle, { ph: L('ph.label') })}${r.t('p', 'kn-prose-aside-text', 'aside', s.aside, { ph: L('ph.text') })}</aside>` : '';
    const text = r.has(body) || r.edit ? `<div class="kn-prose2" data-f="body" data-multi${r.has(body) ? '' : ' data-empty'}${r.attrs({ at: 0, d: head ? 380 : 150 })}>${r.has(body) ? fmtProse(body) : `<p>${esc(L('ph.body'))}</p>`}</div>` : '';
    const cls = ['L-prose', `is-cols-${cols}`, head ? (side ? 'is-side' : 'is-top') : 'is-bare', aside ? 'has-aside' : '', isTruthy(s.dropcap) ? 'has-drop' : ''].filter(Boolean).join(' ');
    return `<div class="${cls}">${head ? `<div class="L-prose-head">${r.heading()}</div>` : ''}<div class="L-prose-main">${text}${aside}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Hintergrund', title: 'Worum es geht.', columns: 2, body: 'Heute werden Auftragsdaten an vielen Stellen mehrfach erfasst: auf Papier beim Kunden, danach im System und noch einmal für den Bericht. Das kostet Zeit und erzeugt Fehler.\nDer Pilot hat gezeigt, dass eine **durchgängig digitale Erfassung** funktioniert – auch an Standorten mit schwacher Verbindung.\n### Was jetzt zählt\n- Ein Standard für alle Teams\n- Schulung vor Ort\n- Klare Verantwortung je Standort' }),
});

/* textcols ----------------------------------------------------------------------------------- */
defineLayout('textcols', {
  render(s, r) {
    const rows = isTruthy(s.rows);
    const items = (s.items || []).slice(0, rows ? 5 : 4);
    const numbered = isTruthy(s.numbered);
    const cols = items
      .map((item, i) => {
        const mark = numbered ? `<span class="kn-tcol-num" aria-hidden="true">${pad(i + 1)}</span>` : item.icon ? `<span class="kn-tcol-icon">${iconAt(item.icon, `items.${i}.icon`)}</span>` : '';
        return `<section class="kn-tcol" data-item="items.${i}"${r.attrs({ ...itemBuild(r, i, 300, 140), fx: rows ? 'left' : 'up' })}>${mark}<div class="kn-tcol-body">${r.t('h3', '', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', 'kn-tcol-text', `items.${i}.text`, item.text, { ph: L('ph.text') })}</div></section>`;
      })
      .join('');
    return `<div class="L-textcols${rows ? ' is-rows' : ''}${numbered ? ' is-numbered' : ''}">${hasHeading(s, r) ? r.heading() : ''}<div class="kn-tcols" style="--n:${Math.max(items.length, 1)}" data-list="items">${cols}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Unser Ansatz', title: 'Drei Gedanken, die uns leiten.', numbered: 'yes', items: [{ title: 'Einfach anfangen', text: 'Ein Standort, ein Team, ein klares Ziel. Was dort funktioniert, wird Standard.' }, { title: 'Gemeinsam lernen', text: 'Jede Rückmeldung fließt in die nächste Version. Wöchentlich, nicht jährlich.' }, { title: 'Sichtbar machen', text: 'Fortschritt ist für alle offen einsehbar – auch das, was noch nicht klappt.' }] }),
});

/* bigtext ------------------------------------------------------------------------------------ */
defineLayout('bigtext', {
  render(s, r) {
    const center = /^(center|centre|mitte|zentriert)$/i.test(String(s.align || '').trim());
    const length = String(s.text || '').length;
    const size = length > 330 ? 'is-l' : length > 200 ? 'is-m' : 'is-s';
    return `<div class="L-bigtext ${center ? 'is-center' : 'is-left'} ${size}"><div class="L-bigtext-inner">${r.t('p', 'kn-eyebrow', 'eyebrow', s.eyebrow, { at: 0, ph: L('ph.eyebrow') })}${r.t('p', 'kn-bigtext', 'text', s.text, { at: 0, d: 150, ph: L('ph.text') })}${r.t('p', 'kn-bigtext-source', 'source', s.source, { at: 0, d: 700, ph: L('ph.source') })}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Unser Anspruch', text: 'Wir arbeiten nicht für den nächsten Bericht. Wir arbeiten, damit sich Menschen auf unsere Arbeit **verlassen können** – heute, morgen und *in jeder Situation*.', source: 'Leitbild 2030' }),
});

/* qa ----------------------------------------------------------------------------------------- */
defineLayout('qa', {
  render(s, r) {
    const terms = isTruthy(s.terms);
    const items = (s.items || []).slice(0, 8);
    const cols = clamp(Number(s.columns) || (items.length >= 4 && !terms ? 2 : 1), 1, 2);
    const list = items
      .map(
        (item, i) =>
          `<article class="kn-faq-item" data-item="items.${i}"${r.attrs({ ...itemBuild(r, i, 280, 110), fx: 'up' })}>${terms ? '' : `<span class="kn-faq-mark" aria-hidden="true">${icon('help')}</span>`}${r.t('h3', 'kn-faq-q', `items.${i}.title`, item.title, { ph: L('ph.item') })}${r.t('p', 'kn-faq-a', `items.${i}.text`, item.text, { ph: L('ph.text') })}</article>`,
      )
      .join('');
    return `<div class="L-qa is-cols-${cols}${terms ? ' is-terms' : ''}">${hasHeading(s, r) ? r.heading() : ''}<div class="kn-faq" data-list="items">${list}</div></div>`;
  },
  sample: () => ({ eyebrow: 'Häufige Fragen', title: 'Was Teams vor dem Start wissen wollen.', items: [{ title: 'Brauchen wir neue Hardware?', text: 'Nein – vorhandene Tablets reichen aus.' }, { title: 'Funktioniert es offline?', text: 'Ja. Daten werden synchronisiert, sobald wieder Netz da ist.' }, { title: 'Wer schult das Team?', text: 'Je Standort ein Champion, begleitet vom Projektteam.' }, { title: 'Was passiert mit alten Berichten?', text: 'Sie werden archiviert und bleiben durchsuchbar.' }] }),
});

/* letter ------------------------------------------------------------------------------------- */
defineLayout('letter', {
  render(s, r) {
    const side = hasHeading(s, r) || r.has(s.image);
    const photo = r.has(s.image) || r.edit ? r.media('image', s.image, { cls: 'kn-letter-photo', at: 0, d: 300, fx: 'fade', alt: s.name || '' }) : '';
    const signature = `<footer class="kn-letter-sign"${r.attrs({ at: 0, d: 800 })}>${r.t('p', 'kn-letter-signoff', 'signoff', s.signoff, { ph: L('ph.signoff') })}<i aria-hidden="true"></i>${r.t('b', 'kn-letter-name', 'name', s.name, { ph: L('ph.name') })}${r.t('span', 'kn-letter-role', 'role', s.role, { ph: L('ph.role') })}</footer>`;
    const body = r.has(s.body) || r.edit ? `<div class="kn-letter-body" data-f="body" data-multi${r.has(s.body) ? '' : ' data-empty'}${r.attrs({ at: 0, d: 450 })}>${r.has(s.body) ? fmtProse(s.body) : `<p>${esc(L('ph.body'))}</p>`}</div>` : '';
    const letter = `<div class="kn-letter">${r.t('p', 'kn-letter-greeting', 'greeting', s.greeting, { at: 0, d: 300, ph: L('ph.greeting') })}${body}${signature}</div>`;
    return `<div class="L-letter${side ? ' has-side' : ''}">${side ? `<div class="L-letter-side">${r.heading()}${photo}</div>` : ''}${letter}</div>`;
  },
  sample: () => ({ eyebrow: 'Vorwort', title: 'Ein Jahr, das uns verändert hat.', greeting: 'Liebe Kolleginnen und Kollegen,', body: 'vor zwölf Monaten haben wir uns vorgenommen, unsere Abläufe **einfacher, schneller und nachvollziehbarer** zu machen.\nHeute arbeiten drei Standorte mit der neuen Lösung – und die Rückmeldungen zeigen, dass sich der Weg lohnt.\nDanke für Ihre Geduld, Ihre Ideen und Ihre Offenheit.', signoff: 'Herzliche Grüße', name: 'Dr. Beispiel Person', role: 'Leitung Digitalisierung' }),
});

