// What happens before each screenshot of the visual guides. Keys match the guide and step ids in src/lib/help-guides.ts.
//
// A guide may have `setup(store, { language })`, which changes the throw-away copy before its server starts (switch on
// the guide's module, for example), and `account: 'editor'` to sign in as the fictitious editor instead of the owner.
// A step receives { page, language, t, go, settle, post, get } and returns what to highlight:
//   highlight: CSS selector, Playwright locator, a list of them (their union) or a rectangle { x, y, width, height }
//   cursor:    optional pointer on a target (its centre) or { target, at: [x, y] } with fractions of the target's box
//   pad:       space around the highlight in CSS pixels (default 8); zoom: 1–3 enlarges small details
// Selectors use data attributes (data-help, data-action, data-tab …), never visible texts or CSS-module classes, so the
// recipes work in every website from the starter and in both CMS languages. Each guide starts in a fresh copy, so the
// steps may save, publish and upload freely.

const help = name => `[data-help="${name}"]`;
const openDialog = name => `${help(name)}[open]`;
const text = '.cms-preview p[contenteditable="true"]';

/** The editor on the homepage, reached like a person would: „Seiten bearbeiten“ and the homepage card. */
async function openHomeInEditor({ page, go, settle }, { outline = true, fit = false } = {}) {
  await go('/admin?view=pages', '[data-page-overview-home]');
  await page.locator('[data-page-overview-home] [data-page-link]').first().click();
  await page.waitForSelector('.cms-editor .cms-preview [contenteditable="true"]');
  await settle(900);
  const toggle = page.locator(help('editor-outline-toggle'));
  if ((await toggle.getAttribute('aria-pressed')) !== String(outline)) {
    await toggle.click();
    await settle(500);
  }
  const fitButton = page.locator(help('preview-fit'));
  if (fit && (await fitButton.count()) && (await fitButton.getAttribute('aria-pressed')) !== 'true') {
    await fitButton.click();
    await settle(700);
  }
}

/** A paragraph with real text in the first part of the page. */
async function paragraph(page) {
  const candidates = page.locator(text);
  for (let index = 0; index < Math.min(await candidates.count(), 12); index++) {
    const candidate = candidates.nth(index);
    if (((await candidate.textContent()) ?? '').trim().length > 40 && (await candidate.isVisible())) return candidate;
  }
  return candidates.first();
}

/** Scrolls the page and every scrolled area back to the top. */
async function toTop(page) {
  await page.evaluate(() => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    for (const element of document.querySelectorAll('*'))
      if (element.scrollTop > 0) element.scrollTo({ top: 0, behavior: 'instant' });
  });
  await page.waitForTimeout(300);
}

async function blur(page) {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
}

/** Opens a group of the navigation if the area sits in a collapsed one. */
async function revealNavigation(page, view) {
  await page.evaluate(id => {
    const item = document.querySelector(`#cms-admin-navigation [data-admin-view="${id}"]`);
    const group = item?.closest('[hidden]');
    if (group && group.previousElementSibling instanceof HTMLElement) group.previousElementSibling.click();
  }, view);
  await page.waitForTimeout(300);
  await page.locator(`#cms-admin-navigation [data-admin-view="${view}"]`).scrollIntoViewIfNeeded();
}

function nextWeekday(offset, hour, minute = 0) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  if (date.getDay() === 0) date.setDate(date.getDate() + 1);
  if (date.getDay() === 6) date.setDate(date.getDate() + 2);
  const pad = value => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(hour)}:${pad(minute)}`;
}

/** Switches a module on in draft and published content of the copy, keeping a configuration the website already has. */
function enableModule(store, key, fallback) {
  for (const side of ['draft', 'published']) {
    const config = store.state[side].config;
    const modules = (config.modules ??= {});
    modules[key] = { ...fallback, ...modules[key], enabled: true };
  }
}

const demoReservations = {
  timeZone: 'Europe/Berlin',
  interval: 30,
  minNotice: 60,
  advanceDays: 45,
  holdHours: 12,
  tables: [
    { id: 'fenster', name: 'Fenster 1', capacity: 2, active: true },
    { id: 'fenster-2', name: 'Fenster 2', capacity: 2, active: true },
    { id: 'runde', name: 'Runder Tisch', capacity: 6, active: true },
  ],
  windows: ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'].map(day => ({
    id: 'abend-' + day,
    day,
    start: '17:30',
    end: '22:00',
    duration: 120,
  })),
  closures: [],
};

/** The headline of the flyer the Flyer Studio guide works on (set in its „text“ step). */
let flyerHeadline = '';

export const recipes = {
  'erste-schritte': {
    steps: {
      uebersicht: async ({ go }) => {
        await go('/admin', help('dashboard-status'));
        return { highlight: help('dashboard-status'), pad: 10 };
      },
      aufgaben: async ({ page }) => {
        const tasks = page.locator(help('dashboard-tasks'));
        return { highlight: tasks, cursor: { target: tasks.locator('button').first(), at: [0.7, 0.7] }, pad: 6 };
      },
      navigation: async () => ({ highlight: [help('workspace-search-button'), '#cms-admin-navigation nav'], pad: 6 }),
      'schnell-finden': async ({ page, settle, t }) => {
        await page.locator(help('workspace-search-button')).click();
        await settle(300);
        await page.keyboard.type(t('Medien', 'Media'), { delay: 60 });
        await settle(600);
        return {
          highlight: openDialog('workspace-search'),
          cursor: { target: `${help('workspace-search-results')} button`, at: [0.4, 0.6] },
          pad: 0,
        };
      },
      hilfe: async ({ page, settle }) => {
        await page.locator(`${openDialog('workspace-search')} [data-action="close"]`).click();
        await settle(500);
        return { highlight: help('header-help'), cursor: { target: help('header-help'), at: [0.62, 0.7] }, pad: 6 };
      },
    },
  },

  'text-aendern': {
    steps: {
      'seite-waehlen': async ({ go }) => {
        await go('/admin?view=pages', '[data-page-overview-home]');
        return {
          highlight: [help('page-overview-tools'), '[data-page-overview-home]'],
          cursor: { target: '[data-page-overview-home] [data-page-link]', at: [0.7, 0.7] },
          pad: 6,
        };
      },
      'text-anklicken': async helpers => {
        await openHomeInEditor(helpers, { outline: false });
        const target = await paragraph(helpers.page);
        await target.scrollIntoViewIfNeeded();
        await helpers.settle(300);
        return { highlight: target, cursor: { target, at: [0.55, 0.6] }, pad: 8 };
      },
      tippen: async ({ page, settle, t }) => {
        const target = await paragraph(page);
        await target.click();
        await settle(300);
        await page.keyboard.press('Control+End');
        await page.keyboard.type(t(' Wir freuen uns auf Ihre Nachricht.', ' We look forward to hearing from you.'), {
          delay: 25,
        });
        await settle(700);
        return { highlight: target, pad: 8, zoom: 1.8 };
      },
      speichern: async () => ({
        highlight: help('editor-save'),
        cursor: { target: help('editor-save'), at: [0.7, 0.7] },
        pad: 6,
      }),
      rueckgaengig: async ({ page, settle }) => {
        await blur(page);
        await settle(400);
        return {
          highlight: help('editor-history'),
          cursor: { target: `${help('editor-history')} button`, at: [0.7, 0.7] },
          pad: 6,
        };
      },
    },
  },

  'bild-austauschen': {
    steps: {
      'bild-bearbeiten': async helpers => {
        await openHomeInEditor(helpers, { outline: false, fit: true });
        const button = helpers.page.locator(`.cms-preview ${help('image-edit')}`).first();
        const figure = button.locator('xpath=..');
        await figure.scrollIntoViewIfNeeded();
        await figure.hover();
        await helpers.settle(400);
        return { highlight: figure, cursor: { target: button, at: [0.45, 0.6] }, pad: 4 };
      },
      mediathek: async ({ page, settle }) => {
        await page
          .locator(`.cms-preview ${help('image-edit')}`)
          .first()
          .evaluate(element => element.click());
        await settle(800);
        const library = page.locator(`${openDialog('image-dialog')} ${help('image-library')}`);
        await library.scrollIntoViewIfNeeded();
        const tiles = library.locator('button');
        const choice = tiles.nth(Math.min(1, (await tiles.count()) - 1));
        await choice.click();
        await settle(500);
        return { highlight: library, cursor: { target: choice, at: [0.5, 0.45] }, pad: 8 };
      },
      hochladen: async ({ page, settle }) => {
        const upload = page.locator(`${openDialog('image-dialog')} ${help('image-upload')}`);
        await upload.scrollIntoViewIfNeeded();
        await settle(300);
        return { highlight: upload, cursor: { target: upload.locator('button'), at: [0.7, 0.7] }, pad: 6 };
      },
      ausschnitt: async ({ page, settle }) => {
        const crop = page.locator(`${openDialog('image-dialog')} ${help('image-crop')}`);
        await crop.scrollIntoViewIfNeeded();
        await settle(300);
        return { highlight: crop, cursor: { target: crop.locator('button').nth(1), at: [0.5, 0.55] }, pad: 6 };
      },
      beschreibung: async ({ page, settle, t }) => {
        const field = page.locator(`${openDialog('image-dialog')} ${help('image-alt')}`);
        await field.scrollIntoViewIfNeeded();
        await field.locator('input').fill(t('Team bei der Besprechung im Studio', 'Team in a meeting at the studio'));
        await settle(300);
        return { highlight: field, cursor: { target: field.locator('input'), at: [0.6, 0.6] }, pad: 6 };
      },
      uebernehmen: async ({ page, settle }) => {
        const apply = page.locator(`${openDialog('image-dialog')} ${help('image-apply')}`);
        await apply.scrollIntoViewIfNeeded();
        await settle(300);
        return { highlight: apply, cursor: { target: apply, at: [0.7, 0.7] }, pad: 6 };
      },
    },
  },

  abschnitte: {
    steps: {
      aufbau: async helpers => {
        await openHomeInEditor(helpers, { outline: true });
        return { highlight: help('editor-outline'), pad: 0 };
      },
      hinzufuegen: async () => ({
        highlight: help('section-toolbar'),
        cursor: { target: `${help('section-toolbar')} [data-action="after"]`, at: [0.6, 0.7] },
        pad: 4,
      }),
      bibliothek: async ({ page, settle, t }) => {
        await page.locator(`${help('section-toolbar')} [data-action="after"]`).click();
        await settle(800);
        await page
          .locator(`${openDialog('section-library')} input`)
          .first()
          .fill(t('Fragen', 'FAQ'));
        await settle(700);
        return {
          highlight: openDialog('section-library'),
          cursor: { target: `${openDialog('section-library')} [data-section-type]`, at: [0.5, 0.4] },
          pad: 0,
        };
      },
      verschieben: async ({ page, settle }) => {
        await page.locator(`${openDialog('section-library')} [data-action="close"]`).click();
        await settle(700);
        const row = page.locator('[data-section-row]').nth(1);
        return {
          highlight: [row.locator('[data-action="up"]'), row.locator('[data-action="down"]')],
          cursor: { target: row.locator('[data-action="up"]'), at: [0.55, 0.6] },
          pad: 6,
        };
      },
      ausblenden: async ({ page, settle }) => {
        const row = page.locator('[data-section-row]').nth(2);
        await row.locator('[data-action="visibility"]').click();
        await settle(500);
        return {
          highlight: row,
          cursor: { target: row.locator('[data-action="visibility"]'), at: [0.55, 0.6] },
          pad: 2,
        };
      },
      entfernen: async ({ page, settle }) => {
        // The bar of the selected first section; it sits at the top of the preview.
        await page.locator('[data-section-row]').first().locator('button').first().click();
        await settle(700);
        await toTop(page);
        await settle(400);
        await page.locator(`${help('section-toolbar')} [data-action="remove"]`).click();
        await settle(600);
        return {
          highlight: openDialog('remove-section'),
          cursor: { target: `${openDialog('remove-section')} [data-action="confirm-remove"]`, at: [0.7, 0.7] },
          pad: 0,
        };
      },
    },
  },

  veroeffentlichen: {
    steps: {
      stand: async helpers => {
        const { page, go, settle, t } = helpers;
        // A saved change that is not online yet.
        await openHomeInEditor(helpers, { outline: false });
        const target = await paragraph(page);
        await target.click();
        await page.keyboard.press('Control+End');
        await page.keyboard.type(t(' Wir freuen uns auf Ihre Nachricht.', ' We look forward to hearing from you.'), {
          delay: 15,
        });
        await settle(300);
        await blur(page);
        await page.locator(help('editor-save')).click();
        await page.waitForFunction(
          selector => document.querySelector(selector)?.hasAttribute('disabled'),
          help('editor-save'),
        );
        await settle(600);
        await go('/admin?view=pages', '[data-page-overview-home]');
        return {
          highlight: [help('page-overview-stamp'), help('page-filters')],
          cursor: { target: '[data-filter="changes"]', at: [0.7, 0.7] },
          pad: 6,
        };
      },
      karte: async ({ page, settle }) => {
        await page.locator('[data-filter="changes"]').click();
        await settle(500);
        const card = page.locator('[data-page-overview-home]');
        return {
          highlight: card,
          cursor: { target: card.locator('[data-page-link]').first(), at: [0.7, 0.7] },
          pad: 6,
        };
      },
      vorschau: async ({ page, settle }) => {
        await page.locator('[data-page-overview-home] [data-page-link]').first().click();
        await page.waitForSelector('.cms-editor .cms-preview');
        await settle(900);
        await page.locator('[data-device="mobile"]').click();
        await settle(900);
        return {
          highlight: help('editor-devices'),
          cursor: { target: '[data-device="mobile"]', at: [0.6, 0.7] },
          pad: 6,
        };
      },
      veroeffentlichen: async () => ({
        highlight: help('editor-publish'),
        cursor: { target: help('editor-publish'), at: [0.7, 0.7] },
        pad: 6,
      }),
      pruefen: async ({ page, settle }) => {
        await page.locator(help('editor-publish')).click();
        await page.waitForSelector(openDialog('publication-review'));
        await settle(800);
        return {
          highlight: `${openDialog('publication-review')} ${help('publication-change')}`,
          cursor: { target: `${openDialog('publication-review')} ${help('publish-now')}`, at: [0.7, 0.7] },
          pad: 6,
        };
      },
      versionen: async ({ page, settle }) => {
        await page.locator(`${openDialog('publication-review')} ${help('publish-now')}`).click();
        await page.waitForSelector(openDialog('publication-review'), { state: 'detached' });
        await settle(800);
        await page.locator('[data-device="desktop"]').click();
        await settle(400);
        await page.locator(help('editor-versions')).click();
        await page.waitForSelector(openDialog('versions'));
        await settle(700);
        const first = page.locator(`${openDialog('versions')} [data-revision]`).first();
        return (await first.count())
          ? { highlight: first, cursor: { target: first.locator('button').last(), at: [0.7, 0.7] }, pad: 6 }
          : { highlight: openDialog('versions'), pad: 0 };
      },
    },
  },

  beitrag: {
    steps: {
      anlegen: async ({ go }) => {
        await go('/admin?view=blog', help('blog-create'));
        return { highlight: help('blog-create'), cursor: { target: help('blog-create'), at: [0.7, 0.7] }, pad: 8 };
      },
      angaben: async ({ page, settle, t }) => {
        await page.locator(help('blog-create')).click();
        await page.waitForSelector(help('post-details'));
        await settle(900);
        const fields = page.locator(`${help('post-details')} textarea`);
        await fields.first().fill(t('Fünf Fragen vor dem ersten Termin', 'Five questions before our first meeting'));
        await fields
          .nth(1)
          .fill(
            t(
              'Was wir vorab klären, damit das erste Gespräch gleich weiterhilft.',
              'What we clarify beforehand so that the first meeting moves things forward.',
            ),
          );
        await settle(500);
        return { highlight: help('post-details'), cursor: { target: fields.first(), at: [0.7, 0.55] }, pad: 0 };
      },
      text: async ({ page, settle, t }) => {
        // The phone preview shows the text at a readable size; the first section after the title takes the body text.
        await page.locator(`${help('post-preview')} [data-device="mobile"]`).click();
        await settle(900);
        const target = page
          .locator(
            `${help('post-preview')} [data-section-id]:not([data-section-id^="blog-title"]) [contenteditable="true"]`,
          )
          .first();
        await target.evaluate(element => element.scrollIntoView({ block: 'center' }));
        await settle(400);
        await target.click({ force: true });
        await settle(400);
        await page.keyboard.press('Control+A');
        await page.keyboard.type(
          t(
            'Ein gutes erstes Gespräch beginnt mit klaren Fragen. Diese fünf helfen uns, Ihr Vorhaben schnell einzuschätzen.',
            'A good first meeting starts with clear questions. These five help us understand your project quickly.',
          ),
          { delay: 4 },
        );
        await target.evaluate(element => element.scrollIntoView({ block: 'center' }));
        await settle(700);
        return { highlight: target, pad: 10 };
      },
      speichern: async ({ page, settle }) => {
        await blur(page);
        await settle(500);
        const actions = page.locator(help('post-actions'));
        return { highlight: actions, cursor: { target: actions.locator('button').nth(-2), at: [0.7, 0.7] }, pad: 6 };
      },
      blog: async ({ page, settle }) => {
        const save = page.locator(`${help('post-actions')} button`).nth(-2);
        if (await save.isEnabled()) {
          await save.click();
          await settle(1000);
        }
        await page.locator(help('post-back')).click();
        await settle(900);
        return { highlight: help('blog-status'), cursor: { target: help('blog-settings'), at: [0.7, 0.7] }, pad: 6 };
      },
    },
  },

  medien: {
    steps: {
      hochladen: async ({ go }) => {
        await go('/admin?view=media', help('media-upload'));
        return {
          highlight: help('media-upload'),
          cursor: { target: `${help('media-upload')} button`, at: [0.7, 0.7] },
          pad: 6,
        };
      },
      suchen: async () => ({
        highlight: [help('media-search'), `${help('media-grid')} button`],
        cursor: { target: `${help('media-grid')} button`, at: [0.5, 0.45] },
        pad: 6,
      }),
      beschreiben: async ({ page, settle }) => {
        await page
          .locator(`${help('media-grid')} button`)
          .first()
          .click();
        await page.waitForSelector(openDialog('media-dialog'));
        await settle(700);
        const field = page.locator(`${openDialog('media-dialog')} ${help('media-alt')}`);
        return { highlight: field, cursor: { target: field.locator('input'), at: [0.7, 0.6] }, pad: 6 };
      },
      fokus: async ({ page, settle }) => {
        const focus = page.locator(`${openDialog('media-dialog')} ${help('media-focus')}`);
        await focus.scrollIntoViewIfNeeded();
        await settle(300);
        return { highlight: focus, cursor: { target: focus.locator('button').nth(1), at: [0.5, 0.55] }, pad: 6 };
      },
      verwendung: async ({ page, settle }) => {
        const usage = page.locator(`${openDialog('media-dialog')} ${help('media-usage')}`);
        await usage.scrollIntoViewIfNeeded();
        await settle(300);
        const save = page.locator(`${openDialog('media-dialog')} ${help('media-save')}`);
        return { highlight: [usage, save], cursor: { target: save, at: [0.7, 0.7] }, pad: 6 };
      },
    },
  },

  anfragen: {
    steps: {
      postfach: async ({ go, post, t }) => {
        // Two fictitious messages through the website's contact form (stored in the copy only; mail is off).
        const message = (name, email, subject, body) =>
          post('/api/contact', {
            name,
            email,
            phone: '+49 30 1234567',
            subject,
            message: body,
            consent: true,
            elapsedMs: 8000,
          });
        await message(
          'Jonas Weber',
          'jonas.weber@example.com',
          t('Rückfrage zum Ablauf', 'Question about the process'),
          t(
            'Hallo, wie lange dauert es vom ersten Gespräch bis zum Start? Viele Grüße',
            'Hello, how long does it take from the first meeting to the start? Best regards',
          ),
        );
        await message(
          'Lena Beispiel',
          'lena.beispiel@example.com',
          t('Anfrage zu Ihrem Angebot', 'Enquiry about your services'),
          t(
            'Guten Tag, ich interessiere mich für Ihr Angebot und hätte gern einen Termin für ein erstes Gespräch. Wann passt es Ihnen in der nächsten Woche?',
            'Hello, I am interested in your services and would like to arrange a first meeting. When would suit you next week?',
          ),
        );
        await go('/admin?view=inquiries', help('inquiries-list'));
        return {
          highlight: help('inquiries-list'),
          cursor: { target: `${help('inquiries-list')} [data-inquiry-id]`, at: [0.6, 0.5] },
          pad: 6,
        };
      },
      lesen: async ({ page, settle }) => {
        await page
          .locator(`${help('inquiries-list')} [data-inquiry-id]`)
          .first()
          .click();
        await settle(700);
        const header = page.locator(help('inquiry-header'));
        return {
          highlight: header,
          cursor: { target: header.locator('a[href^="mailto:"]').last(), at: [0.6, 0.6] },
          pad: 6,
        };
      },
      status: async ({ page, settle }) => {
        const field = page.locator(help('inquiry-status'));
        await field.locator('select').selectOption('in-progress');
        await settle(800);
        await field.scrollIntoViewIfNeeded();
        await settle(300);
        return { highlight: field, cursor: { target: field.locator('select'), at: [0.6, 0.6] }, pad: 6 };
      },
      notiz: async ({ page, settle, t }) => {
        const field = page.locator(help('inquiry-note'));
        await field
          .locator('textarea')
          .fill(t('Rückruf am Dienstag um 10 Uhr vereinbart.', 'Call back arranged for Tuesday at 10 am.'));
        await page.locator(help('inquiry-note-save')).scrollIntoViewIfNeeded();
        await settle(300);
        return {
          highlight: [field, help('inquiry-note-save')],
          cursor: { target: help('inquiry-note-save'), at: [0.7, 0.7] },
          pad: 6,
        };
      },
      finden: async ({ page, settle }) => {
        await page.locator(help('inquiry-note-save')).click();
        await settle(800);
        await toTop(page);
        return {
          highlight: [help('inquiries-toolbar'), help('inquiries-export')],
          cursor: { target: help('inquiries-export'), at: [0.7, 0.7] },
          pad: 6,
        };
      },
    },
  },

  zugang: {
    steps: {
      oeffnen: async ({ page, go }) => {
        await go('/admin', help('dashboard-status'));
        await revealNavigation(page, 'settings');
        return {
          highlight: '#cms-admin-navigation [data-admin-view="settings"]',
          cursor: { target: '#cms-admin-navigation [data-admin-view="settings"]', at: [0.4, 0.65] },
          pad: 4,
        };
      },
      passwort: async ({ page, settle }) => {
        await page.locator('#cms-admin-navigation [data-admin-view="settings"]').click();
        await settle(700);
        await page.locator('[data-area="security"]').click();
        await settle(600);
        const form = page.locator(help('password-form'));
        return { highlight: form, cursor: { target: form.locator('input').first(), at: [0.4, 0.6] }, pad: 6 };
      },
      darstellung: async ({ page, settle }) => {
        await page.locator('[data-area="app"]').click();
        await settle(600);
        return {
          highlight: help('cms-scheme'),
          cursor: { target: '[data-scheme-option="dark"]', at: [0.6, 0.7] },
          pad: 6,
        };
      },
      sprache: async () => ({
        highlight: help('language-switch'),
        cursor: { target: `${help('language-switch')} button[lang="en"]`, at: [0.6, 0.7] },
        pad: 6,
      }),
    },
  },

  'mein-zugang': {
    account: 'editor',
    steps: {
      oeffnen: async ({ page, go }) => {
        await go('/admin', '#cms-admin-navigation');
        await revealNavigation(page, 'account');
        return {
          highlight: '#cms-admin-navigation [data-admin-view="account"]',
          cursor: { target: '#cms-admin-navigation [data-admin-view="account"]', at: [0.4, 0.65] },
          pad: 4,
        };
      },
      passwort: async ({ page, settle }) => {
        await page.locator('#cms-admin-navigation [data-admin-view="account"]').click();
        await settle(800);
        const form = page.locator(help('password-form'));
        return { highlight: form, cursor: { target: form.locator('input').first(), at: [0.4, 0.6] }, pad: 6 };
      },
      darstellung: async ({ page, settle }) => {
        await page.locator(help('cms-scheme')).scrollIntoViewIfNeeded();
        await settle(300);
        return {
          highlight: help('cms-scheme'),
          cursor: { target: '[data-scheme-option="dark"]', at: [0.6, 0.7] },
          pad: 6,
        };
      },
      sprache: async ({ page, settle }) => {
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle(300);
        return {
          highlight: help('language-switch'),
          cursor: { target: `${help('language-switch')} button[lang="en"]`, at: [0.6, 0.7] },
          pad: 6,
        };
      },
    },
  },

  termine: {
    setup: store => enableModule(store, 'consultations', {}),
    steps: {
      zeitfenster: async ({ page, go, settle }) => {
        await go('/admin', '#cms-admin-navigation');
        await revealNavigation(page, 'appointments');
        await page.locator('#cms-admin-navigation [data-admin-view="appointments"]').click();
        const form = page.locator(help('appointments-form'));
        await form.waitFor();
        await settle(800);
        await form.locator('input[type="datetime-local"]').fill(nextWeekday(7, 10, 30));
        await form.locator('input[type="number"]').fill('30');
        return { highlight: form, cursor: { target: form.locator('button[type="submit"]'), at: [0.7, 0.7] }, pad: 6 };
      },
      liste: async ({ page, go, settle, post, get, t }) => {
        const form = page.locator(help('appointments-form'));
        await form.locator('button[type="submit"]').click();
        await settle(900);
        await form.locator('input[type="datetime-local"]').fill(nextWeekday(8, 14, 0));
        await form.locator('input[type="number"]').fill('30');
        await form.locator('button[type="submit"]').click();
        await settle(900);
        // A fictitious guest books the second time slot, as a visitor would on the website.
        const { slots } = await get('/api/consultations');
        if (slots?.length > 1)
          await post('/api/consultations', {
            slotId: slots[1].id,
            name: 'Lena Beispiel',
            email: 'lena.beispiel@example.com',
            language: t('de', 'en'),
            consent: true,
          }).catch(() => undefined);
        await go('/admin/termine', `${help('appointments-slots')} li`);
        await settle(600);
        return { highlight: help('appointments-slots'), pad: 6 };
      },
      buchungen: async ({ page, settle }) => {
        await page.locator('[data-tab="bookings"]').click();
        await settle(700);
        return {
          highlight: help('appointments-bookings'),
          cursor: { target: '[data-tab="bookings"]', at: [0.6, 0.7] },
          pad: 6,
        };
      },
    },
  },

  shop: {
    setup: store => {
      for (const side of ['draft', 'published']) {
        const modules = (store.state[side].config.modules ??= {});
        modules.commerce ??= { enabled: false, currency: 'EUR', shippingCents: 0, products: [] };
      }
    },
    steps: {
      sortiment: async ({ go, settle }) => {
        await go('/admin?view=commerce', help('commerce-tabs'));
        await settle(600);
        return {
          highlight: [`${help('commerce-tabs')} [data-tab="products"]`, help('commerce-add-product')],
          cursor: { target: help('commerce-add-product'), at: [0.7, 0.7] },
          pad: 6,
        };
      },
      produkt: async ({ page, settle, t }) => {
        await page.locator(help('commerce-add-product')).click();
        await settle(700);
        const product = page.locator(help('commerce-product')).last();
        const inputs = product.locator('input');
        await inputs.first().fill(t('Beratungsgespräch, 60 Minuten', 'Consultation, 60 minutes'));
        await product
          .locator('textarea')
          .first()
          .fill(
            t(
              'Ein persönliches Gespräch zu Ihrem Vorhaben, vor Ort oder per Video.',
              'A personal conversation about your project, in person or by video.',
            ),
          );
        await product.evaluate(element => element.scrollIntoView({ block: 'start' }));
        await page.evaluate(() => window.scrollBy(0, -90));
        await settle(500);
        return { highlight: product, cursor: { target: inputs.first(), at: [0.6, 0.6] }, pad: 4 };
      },
      bestellungen: async ({ page, settle }) => {
        await page.evaluate(() => window.scrollTo(0, 0));
        await settle(300);
        await page.locator(`${help('commerce-tabs')} [data-tab="orders"]`).click();
        await settle(900);
        return {
          highlight: help('commerce-orders'),
          cursor: { target: `${help('commerce-tabs')} [data-tab="orders"]`, at: [0.6, 0.7] },
          pad: 6,
        };
      },
      veroeffentlichen: async () => ({
        highlight: help('commerce-actions'),
        cursor: { target: `${help('commerce-actions')} button`, at: [0.7, 0.7] },
        pad: 6,
      }),
    },
  },

  speisekarte: {
    setup: store => enableModule(store, 'restaurantMenu', { categories: [] }),
    steps: {
      kategorie: async ({ page, go, settle, t }) => {
        await go('/admin?view=restaurant-menu', help('menu-categories'));
        await page.locator(help('menu-add-category')).click();
        await settle(600);
        await page.locator(`${help('menu-category-name')} input`).fill(t('Vorspeisen', 'Starters'));
        await settle(400);
        return {
          highlight: help('menu-categories'),
          cursor: { target: help('menu-add-category'), at: [0.7, 0.7] },
          pad: 6,
        };
      },
      eintrag: async ({ page, settle, t }) => {
        await page.locator(help('menu-add-item')).click();
        await settle(700);
        const item = page.locator(help('menu-item')).last();
        const fields = item.locator('input, textarea');
        await fields.nth(0).fill(t('Rote-Bete-Carpaccio', 'Beetroot carpaccio'));
        await fields
          .nth(1)
          .fill(
            t(
              'Mit Ziegenkäse, Walnüssen und Honig-Senf-Dressing',
              'With goat cheese, walnuts and honey mustard dressing',
            ),
          );
        await item
          .locator('input[inputmode="decimal"], input[inputmode="numeric"]')
          .last()
          .fill(t('9,50', '9.50'))
          .catch(() => undefined);
        await item.evaluate(element => element.scrollIntoView({ block: 'center' }));
        await settle(500);
        return { highlight: item, cursor: { target: fields.nth(0), at: [0.6, 0.6] }, pad: 4 };
      },
      veroeffentlichen: async ({ page, settle }) => {
        await toTop(page);
        const save = page.locator(`${help('hospitality-actions')} button`).nth(-2);
        if (await save.isEnabled()) {
          await save.click();
          await settle(1200);
        }
        return {
          highlight: help('hospitality-actions'),
          cursor: { target: `${help('hospitality-actions')} button:last-child`, at: [0.7, 0.7] },
          pad: 6,
        };
      },
    },
  },

  reservierungen: {
    setup: store => {
      for (const side of ['draft', 'published']) {
        const modules = (store.state[side].config.modules ??= {});
        const current = modules.reservations;
        modules.reservations =
          current?.settings?.tables?.length && current.settings.windows?.length
            ? { ...current, enabled: true }
            : { enabled: true, settings: demoReservations };
      }
    },
    steps: {
      tische: async ({ page, go, settle }) => {
        await go('/admin?view=reservations', help('reservation-tabs'));
        await page.locator(`${help('reservation-tabs')} [data-tab="settings"]`).click();
        await settle(800);
        return {
          highlight: [`${help('reservation-tabs')} [data-tab="settings"]`, help('reservation-settings')],
          cursor: { target: `${help('reservation-tabs')} [data-tab="settings"]`, at: [0.6, 0.7] },
          pad: 6,
        };
      },
      anfragen: async ({ page, settle, post, t }) => {
        // A fictitious guest asks for a table through the public reservation API, as the website's widget would.
        // Times that the website's own opening hours do not offer are skipped.
        for (const [day, time] of [
          [4, '19:00'],
          [5, '19:00'],
          [6, '12:30'],
          [7, '19:00'],
          [8, '18:00'],
        ]) {
          const date = nextWeekday(day, 12).slice(0, 10);
          const booked = await post('/api/reservations', {
            date,
            time,
            party: 2,
            name: 'Lena Beispiel',
            email: 'lena.beispiel@example.com',
            note: t('Wenn möglich am Fenster.', 'By the window if possible.'),
            language: t('de', 'en'),
            requestId: crypto.randomUUID(),
          }).then(
            () => true,
            () => false,
          );
          if (booked) break;
        }
        await page.locator(`${help('reservation-tabs')} [data-tab="requests"]`).click();
        await page.waitForSelector(help('reservation-entry'));
        await settle(800);
        return { highlight: [help('reservation-filters'), help('reservation-entry')], pad: 6 };
      },
      zusagen: async ({ page }) => {
        const decision = page.locator(help('reservation-decision')).first();
        return { highlight: decision, cursor: { target: decision.locator('button').first(), at: [0.7, 0.7] }, pad: 6 };
      },
    },
  },

  newsletter: {
    steps: {
      neu: async ({ page, go, settle }) => {
        page.on('dialog', dialog => void dialog.accept());
        await go('/admin/newsletter', help('newsletter-new'));
        await settle(500);
        return {
          highlight: help('newsletter-new'),
          cursor: { target: help('newsletter-new'), at: [0.7, 0.7] },
          pad: 6,
        };
      },
      ausgabe: async ({ page, settle, t }) => {
        await page.locator(help('newsletter-new')).click();
        await settle(700);
        const editor = page.locator(help('newsletter-editor'));
        const inputs = editor.locator('input');
        await inputs.nth(0).fill(t('Neuigkeiten aus dem Studio', 'News from the studio'));
        await inputs
          .nth(1)
          .fill(t('Neue Termine und ein Blick hinter die Kulissen', 'New dates and a look behind the scenes'));
        await inputs
          .nth(2)
          .fill(t('Neue Termine im Dezember', 'New dates in December'))
          .catch(() => undefined);
        await editor
          .locator('textarea')
          .first()
          .fill(
            t(
              'Ab sofort können Sie wieder Termine für ein erstes Gespräch buchen. Wir freuen uns auf Sie.',
              'You can book a first meeting with us again from today. We look forward to seeing you.',
            ),
          )
          .catch(() => undefined);
        await settle(900);
        return { highlight: editor, cursor: { target: inputs.nth(0), at: [0.6, 0.6] }, pad: 4 };
      },
      empfaenger: async ({ page, settle }) => {
        await page.locator(`${help('newsletter-tabs')} [data-tab="audience"]`).click();
        await settle(800);
        return {
          highlight: help('newsletter-audience'),
          cursor: { target: `${help('newsletter-tabs')} [data-tab="audience"]`, at: [0.6, 0.7] },
          pad: 6,
        };
      },
      einrichtung: async ({ page, settle }) => {
        await page.locator(`${help('newsletter-tabs')} [data-tab="settings"]`).click();
        await settle(800);
        return {
          highlight: help('newsletter-setup'),
          cursor: { target: `${help('newsletter-tabs')} [data-tab="settings"]`, at: [0.6, 0.7] },
          pad: 6,
        };
      },
    },
  },
  praesentation: {
    setup: store => enableModule(store, 'presentationStudio', {}),
    steps: {
      neu: async ({ go, settle }) => {
        await go('/admin/presentations', help('presentation-new'));
        await settle(600);
        return {
          highlight: help('presentation-new'),
          cursor: { target: help('presentation-new'), at: [0.7, 0.7] },
          pad: 6,
        };
      },
      anlegen: async ({ page, settle, t, language }) => {
        await page.locator(help('presentation-new')).click();
        const dialog = openDialog('presentation-new-dialog');
        await page.waitForSelector(`${dialog} [data-source="start"]`);
        // The slides speak the language of the guide.
        await page.locator(`${dialog} [data-lang="${language}"]`).click();
        const title = page.locator(`${dialog} input:not([type])`).last();
        await title.fill(t('Angebot für die Hausverwaltung', 'Proposal for the property manager'));
        await settle(700);
        return { highlight: dialog, cursor: { target: `${dialog} [data-source="start"]`, at: [0.6, 0.5] }, pad: 0 };
      },
      studio: async ({ page, settle }) => {
        await page.locator(help('presentation-create')).click();
        await page.waitForSelector(`${help('presentation-studio-frame')}[data-ready]`, { timeout: 90000 });
        await settle(2500);
        return {
          highlight: help('presentation-studio-frame'),
          cursor: { target: help('presentation-studio-frame'), at: [0.62, 0.38] },
          pad: 0,
        };
      },
      kommentare: async ({ page, settle, t }) => {
        await page.locator(help('presentation-comments')).click();
        const panel = help('presentation-comments-panel');
        await page.waitForSelector(`${panel} textarea`);
        await page
          .locator(`${panel} textarea`)
          .fill(
            t(
              'Bitte die Zahlen auf dieser Folie noch einmal prüfen.',
              'Please double-check the figures on this slide.',
            ),
          );
        await page.locator(`${panel} button[type="submit"]`).click();
        await page.waitForSelector(`${panel} article`);
        await settle(800);
        return { highlight: panel, cursor: { target: `${panel} article`, at: [0.7, 0.6] }, pad: 0 };
      },
      teilen: async ({ page, settle }) => {
        await page.locator(help('presentation-share')).click();
        await page.waitForSelector(`${help('presentation-share-panel')} form`);
        await settle(800);
        return {
          highlight: help('presentation-share-panel'),
          cursor: { target: `${help('presentation-share-panel')} form button[type="submit"]`, at: [0.5, 0.6] },
          pad: 0,
        };
      },
      herunterladen: async ({ page, settle }) => {
        await page.locator(help('presentation-share')).click();
        await settle(300);
        await page.locator(help('presentation-download')).click();
        await page.waitForSelector(help('presentation-download-menu'));
        await settle(600);
        return {
          highlight: [help('presentation-download'), help('presentation-download-menu')],
          cursor: { target: `${help('presentation-download-menu')} button >> nth=1`, at: [0.4, 0.6] },
          pad: 6,
        };
      },
    },
  },
  flyer: {
    setup: store => enableModule(store, 'flyerStudio', {}),
    steps: {
      neu: async ({ go, settle }) => {
        await go('/admin/flyers', help('flyer-new'));
        await settle(600);
        return { highlight: help('flyer-new'), cursor: { target: help('flyer-new'), at: [0.7, 0.7] }, pad: 6 };
      },
      vorlage: async ({ page, settle, language }) => {
        await page.locator(help('flyer-new')).click();
        const dialog = openDialog('flyer-new-dialog');
        await page.waitForSelector(`${dialog} [data-template]`);
        await page.locator(`${dialog} [data-template-language="${language}"]`).click();
        const card = page.locator(`${dialog} [data-template="angebot"]`);
        await card.click();
        await settle(1200);
        return { highlight: dialog, cursor: { target: card, at: [0.55, 0.45] }, pad: 0 };
      },
      text: async ({ page, settle, t }) => {
        await page.locator(help('flyer-create')).click();
        await page.waitForSelector('[data-flyer-paper]');
        await page.evaluate(() => document.fonts.ready);
        await settle(1200);
        // The largest text of the first page is the headline.
        flyerHeadline = await page.evaluate(async () => {
          const response = await fetch(
            '/api/admin/flyers/item?id=' + encodeURIComponent(sessionStorage.getItem('ws-flyer-open') ?? ''),
            { credentials: 'same-origin' },
          );
          const { flyer } = await response.json();
          return flyer.doc.panels[0].elements
            .filter(element => element.type === 'text')
            .sort((a, b) => b.style.size - a.style.size)[0].id;
        });
        const headline = page.locator(`[data-element-id="${flyerHeadline}"]`);
        await headline.dblclick();
        await page.waitForSelector('[data-flyer-paper] [contenteditable="true"]');
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type(t('Unser Angebot für den Sommer.', 'Our offer for the summer.'));
        await page.keyboard.press('Escape');
        await settle(800);
        return { highlight: headline, cursor: { target: headline, at: [0.8, 0.6] }, pad: 8 };
      },
      grafik: async ({ page, settle }) => {
        await page.locator(help('flyer-tool-graphics')).click();
        await page.waitForSelector(`${help('flyer-graphics')} [data-graphic-choice]`);
        await settle(900);
        return {
          highlight: help('flyer-graphics'),
          cursor: { target: `${help('flyer-graphics')} [data-graphic-choice]`, at: [0.6, 0.55] },
          pad: 0,
        };
      },
      position: async ({ page, settle }) => {
        await page.keyboard.press('Escape');
        await settle(300);
        // A click in the middle selects the headline (its handles sit on the corners and edges).
        await page.locator(`[data-element-id="${flyerHeadline}"]`).click();
        await settle(400);
        await page.locator(help('flyer-tool-position')).click();
        await page.waitForSelector(help('flyer-position'));
        await settle(600);
        return { highlight: help('flyer-position'), cursor: { target: help('flyer-center'), at: [0.5, 0.6] }, pad: 6 };
      },
      pdf: async ({ page, settle }) => {
        await page.keyboard.press('Escape');
        await settle(300);
        await page.locator(help('flyer-pdf')).click();
        await page.waitForSelector(openDialog('flyer-export'));
        await settle(2200);
        return {
          highlight: openDialog('flyer-export'),
          cursor: { target: help('flyer-export-create'), at: [0.6, 0.6] },
          pad: 0,
        };
      },
    },
  },
};
