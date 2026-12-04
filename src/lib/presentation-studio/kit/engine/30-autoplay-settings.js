/* Auto-play settings in the editor: seconds per slide, pace, loop and auto-start for the whole deck. */
function openAutoSettings() {
  commitActiveEdit();
  const paces = [['slow', T('Ruhig', 'Relaxed')], ['normal', T('Normal', 'Normal')], ['fast', T('Zügig', 'Brisk')]];
  // Reading time at normal pace; the other paces scale it linearly.
  const base = DECK.slides.map((_, i) => autoPlan(i, { own: false, pace: 1 }).reduce((sum, ms) => sum + ms, 0));
  const ownOf = i => Number(DECK.slides[i].duration) || 0;
  const estimate = i => Math.max(1, Math.round((base[i] * AUTO_PACES[autoPaceName()]) / 1000));
  const span = s => (s >= 60 ? `${Math.floor(s / 60)}:${pad(Math.round(s % 60))} min` : `${s} s`);
  const secondsInput = (attrs, label) => `<label class="kn-auto-sec" data-auto="auto ≈"><input type="number" min="1" max="600" step="1" inputmode="numeric" ${attrs} aria-label="${esc(label)}"><span>s</span></label>`;
  const rows = DECK.slides
    .map((slide, i) => {
      const s = localized(slide);
      const headingHtml = String(s.html || '').match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i)?.[1];
      const heading = headingHtml && new DOMParser().parseFromString(headingHtml, 'text/html').body.textContent;
      const name = String(s.title || s.quote || s.text || s.lead || heading || '').replace(/[*_=`#|]/g, '').replace(/\s+/g, ' ').trim();
      return `<li class="kn-auto-row${i === S.index ? ' is-current' : ''}"><b>${pad(i + 1)}</b><span class="kn-auto-name"><strong>${esc(name || L(`layout.${slide.layout}`))}</strong><em>${esc(L(`layout.${slide.layout}`))}</em></span>${secondsInput(`data-i="${i}" value="${ownOf(i) || ''}"`, T(`Sekunden für Folie ${i + 1}`, `Seconds for slide ${i + 1}`))}</li>`;
    })
    .join('');
  const pace = autoPaceName();
  const checkbox = (key, title, hint) => `<label class="kn-auto-toggle"><input type="checkbox" data-opt="${key}"${isTruthy(DECK.meta[key]) ? ' checked' : ''}><span><b>${esc(title)}</b><small>${esc(hint)}</small></span></label>`;
  const modal = openModal(
    `<div class="kn-auto"><header class="kn-modal-head"><div><strong>${esc(T('Auto-Modus', 'Auto-play'))}</strong><span>${esc(T('So lange bleibt jede Folie stehen, wenn die Präsentation von selbst läuft (Taste A beim Präsentieren). Feld leer lassen = automatisch nach Textmenge.', 'How long each slide stays when the presentation plays by itself (key A while presenting). Leave a field empty = timed by the amount of text.'))}</span></div><button type="button" class="kn-icon-btn" data-close aria-label="${esc(L('close'))}">${icon('close')}</button></header>
  <div class="kn-auto-body kn-scroll">
    <section class="kn-auto-opts">
      <fieldset class="kn-auto-pace"><legend>${esc(T('Tempo bei „automatisch“', 'Pace for “auto”'))}</legend>${paces.map(([value, label]) => `<label><input type="radio" name="pace" value="${value}"${value === pace ? ' checked' : ''}><span>${esc(label)}</span></label>`).join('')}</fieldset>
      ${checkbox('autoloop', T('Endlos wiederholen', 'Loop'), T('Nach der letzten Folie geht es von vorne los.', 'After the last slide it starts over.'))}
      ${checkbox('autoplay', T('Beim Öffnen sofort abspielen', 'Play as soon as it opens'), T('Für Bildschirme am Messestand, im Foyer oder im Schaufenster.', 'For screens at a booth, in a lobby or a shop window.'))}
    </section>
    <div class="kn-auto-all"><span>${esc(T('Alle Folien', 'All slides'))}</span>${secondsInput('data-all placeholder="8"', T('Sekunden für alle Folien', 'Seconds for all slides'))}<button type="button" class="kn-btn" data-set-all>${esc(T('Übernehmen', 'Apply'))}</button><button type="button" class="kn-btn" data-reset-all>${icon('replay')}${esc(T('Alle automatisch', 'All auto'))}</button></div>
    <ol class="kn-auto-list">${rows}</ol>
  </div>
  <footer class="kn-modal-foot"><span class="kn-auto-total"></span><button type="button" class="kn-btn" data-close>${esc(L('close'))}</button><button type="button" class="kn-btn is-primary" data-play>${icon('play')}${esc(T(`Ab Folie ${S.index + 1} abspielen`, `Play from slide ${S.index + 1}`))}</button></footer></div>`,
    'is-auto',
  );
  const inputs = [...modal.querySelectorAll('input[data-i]')];
  const refresh = () => {
    let total = 0;
    for (const input of inputs) {
      const i = Number(input.dataset.i);
      input.placeholder = String(estimate(i));
      if (document.activeElement !== input) input.value = ownOf(i) ? String(ownOf(i)) : '';
      total += ownOf(i) || estimate(i);
    }
    modal.querySelector('.kn-auto-total').textContent = T(`Gesamt ≈ ${span(total)}`, `Total ≈ ${span(total)}`);
  };
  let touched = false;
  const change = fn => {
    if (!touched) pushUndo();
    touched = true;
    fn();
    markDirty();
    refresh();
  };
  const setSeconds = (slide, value) => {
    if (value > 0) slide.duration = String(Math.round(Math.min(value, 600) * 10) / 10);
    else delete slide.duration;
  };
  refresh();
  modal.addEventListener('input', event => {
    const input = event.target.closest('input[data-i]');
    if (input) change(() => setSeconds(DECK.slides[Number(input.dataset.i)], Number.parseFloat(input.value)));
  });
  modal.addEventListener('change', event => {
    const input = event.target;
    if (input.name === 'pace')
      change(() => {
        if (input.value === 'normal') delete DECK.meta.autopace;
        else DECK.meta.autopace = input.value;
      });
    else if (input.dataset.opt)
      change(() => {
        if (input.checked) DECK.meta[input.dataset.opt] = 'yes';
        else delete DECK.meta[input.dataset.opt];
        if (input.dataset.opt === 'autoloop') setLoop(input.checked, true);
      });
    else if (input.dataset.i !== undefined) refresh();
  });
  modal.addEventListener('click', event => {
    if (event.target.closest('[data-set-all]')) {
      const all = modal.querySelector('input[data-all]');
      const value = Number.parseFloat(all.value);
      if (!(value > 0)) return all.focus();
      change(() => DECK.slides.forEach(slide => setSeconds(slide, value)));
    } else if (event.target.closest('[data-reset-all]')) {
      change(() => DECK.slides.forEach(slide => setSeconds(slide, 0)));
    } else if (event.target.closest('[data-play]')) {
      closeModal();
      setEdit(false);
      setAuto(true);
    }
  });
  modal.querySelector('.kn-auto-row.is-current input')?.focus();
}

