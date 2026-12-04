## Format

```text
---
title: Title of the presentation
subtitle: Occasion · date
lang: en
---

layout: title
eyebrow: Occasion · date
title: The headline as a full sentence.
subtitle: The second, calmer line.
chips: Topic A | Topic B | Topic C
notes: |
  What I say on this slide, 40 to 90 words.

---

layout: cards
title: Three reasons it pays off.
items:
  - icon: shield
    title: Secure
    text: One sentence of explanation.
  - icon: bolt
    title: Fast
    text: One sentence of explanation.
  - icon: team
    title: Together
    text: One sentence of explanation.
notes: |
  Speaker notes.
```

- Head block at the very top between two `---` lines: `title`, `subtitle`, `lang` (`en` or `de`).
- Every slide starts with `layout:` and ends before a `---` line.
- Fields: `field: value`, at the start of the line, lower case, with the field names below.
- Lists: `items:` and below it `  - title: …`; further fields of the same entry indented by four spaces underneath.
- `notes: |` is the last field of every slide; every line below it indented by two spaces.
- Bilingual (English and German with a switch): `languages: en, de` and `title@de:` in the head block. Every text field gets its translation `field@de:` right below it, in list entries too, and `notes@de: |` after `notes`.
- Emphasis in text: `**bold**`, `*accent*` – at most one per text.

## Layouts – by the shape of the content

The studio has 58 layouts. For every slide decide the **shape of the content** first (a number, a process, a comparison …), then pick a layout from that group – not `bullets` or `cards` for everything. When a shape comes back, take another layout of the same group. Only these layouts, with these fields. Every slide can have `eyebrow` (kicker line), `title`, `subtitle`, `lead` (one explaining sentence) and `notes`.

**Opening and structure**
- `title` – opening: `chips: A | B | C`
- `agenda` – agenda: `items` (title, text)
- `chapter` – chapter divider: `title`, `lead`
- `closing` – closing: `title`, `lead`, `contacts` (list: email, phone, link)

**Breather, one message**
- `statement` – one big statement, punchline on click: `text`, `accent`
- `bigtext` – one paragraph in large type (stance, mission): `text`, `source`
- `quote` – a real quote: `quote`, `name`, `role`
- `fullbleed` – full-screen photo with title: `image` (image idea), `title`, `lead`

**Reasons, principles, offers**
- `bullets` – 3–5 points, click by click: `items` (title, text)
- `cards` – 2–6 cards: `items` (icon, title, text)
- `areas` – 2–9 numbered fields, name in large type: `items` (title, text)
- `textcols` – 2–4 text columns: `items` (title, text)
- `icongrid` – grid of up to 12 icons: `items` (icon, title, text)
- `summary` – summary: `items` (title, text), `recommendation`

**System, structure, relations**
- `orbit` – core with 4–6 stations: `core`, `items` (icon, title)
- `hub` – question on the left, core with 2–4 building blocks: `core`, `coreicon`, `items` (icon, title, text)
- `tree` – org chart, head with 2–5 branches: `core`, `items` (icon, title, text)
- `pyramid` – 3–5 levels from top to base: `items` (title, text)
- `venn` – overlap of 2–3 circles: `items` (title, text), `core`

**Numbers**
- `stats` – 2–4 big numbers: `items` (value, label, text), `source`
- `versus` – 2–3 numbers side by side: `items` (label, value, text), `highlight`, `source`
- `rings` – 2–4 percentage rings: `items` (value, label, text), `source`
- `kpi` – up to 6 KPI tiles: `items` (label, value, delta, note), `source`
- `progress` – progress per area: `items` (title, text, value in %, state: green | amber | red)

**Charts**
- `columns` – columns: `unit`, `items` (label, value), `source`
- `chart` – horizontal bars: `items` (label, value), `highlight`, `source`
- `line` – trend, up to 4 series: `labels: 2023 | 2024 | 2025`, `unit`, `items` (label, values: 1 | 2 | 3), `source`
- `donut` – shares of a whole: `items` (label, value), `center`, `source`
- `waterfall` – from start to end value: `unit`, `items` (label, value – first = start value, then +/−), `source`
- `funnel` – funnel with 3–6 stages: `items` (label, value, text), `source`

**Process, approach**
- `process` – 3–6 steps: `items` (icon, title, text)
- `phases` – phases with “we are here”: `items` (icon, title, text), `current` (number)
- `pipeline` – lists leading to a result: `items` (icon, title, `text: |` with `- ` lines), `result`, `resulttext`
- `cycle` – cycle: `core`, `items` (icon, title, text)
- `stairs` – maturity stairs: `items` (title, text), `current` (step “today”)

**Time and plan**
- `timeline` – milestones: `items` (date, title, text), `current` (number)
- `roadmap` – initiatives over time: `labels: Q1 | Q2 | Q3 | Q4`, `items` (lane, title, from, to)
- `journey` – customer or employee journey with mood: `items` (stage, icon, title, text, score from -2 to 2)
- `checklist` – tasks with status: `items` (title, text, state: done | next | open | risk)

**Comparison, decision**
- `compare` – before / after: `left`, `leftitems`, `right`, `rightitems` (each title, text)
- `table` – comparison table: `labels: Criterion | A | B`, `items` (title, values: x | y), `highlight`
- `options` – 2–4 options: `items` (title, value, text, features: a | b), `highlight` (recommended)
- `matrix` – 2×2 matrix: `yaxis`, `xaxis`, `items` (four quadrants: title, text)
- `swot` – SWOT: `strengths`, `weaknesses`, `opportunities`, `threats` (each a list with `  - title: …`)

**Text to read**
- `prose` – text page: `body: |` (paragraphs)
- `text` – running text with a fact column: `body: |`, `items` (value, label) or `quote` + `source`
- `qa` – questions and answers: `items` (title = question, text = answer)
- `letter` – letter, foreword: `greeting`, `body: |`, `signoff`, `name`, `role`
- `code` – code or prompt: `file`, `code: |`

**People and images**
- `people` – team: `items` (name, role, text)
- `persona` – persona: `name`, `role`, `quote`, `items` (icon, title, `text: |` with `- ` lines)
- `media` – image and text: `image` (image idea in one sentence), `items` (2–4 short points)

**Product, screens, approach**
- `sequence` – 3–5 image tiles with arrows (need → concept → product): `items` (title = caption, visual: person | wire | screen | phone | number | icon, text, value)
- `insight` – user voice → decision → screen: `quote`, `decision`, `screen`, `status`, `items` (title, state: done | next)
- `device` – features next to a phone or browser: `items` (icon, title, text), `screen`, `status`, `rightitems` (title, text, value)
- `kit` – shared building blocks on the left, products using them on the right: `left`, `right`, `items` (title, text, visual: pill | button | input | chip | toggle | check), `rightitems` (icon, title, text)
- `mockup` – screenshots in MacBook, tablet, phone: `items` (device: laptop | tablet | phone, image)

The 58th layout, `custom` (your own scene in HTML), needs the full guide and is not allowed here.

**Variants.** When a layout comes back, use a different variant:
- `prose`: `columns: 1` | `2` | `3`, `headline: side`, `dropcap: yes`, side box with `asidetitle` + `aside: |`
- `textcols`: `numbered: yes` (large numbers) or `rows: yes` (stacked)
- `cards`, `icongrid`, `areas`, `kpi`: `columns: 2` | `3` | `4`
- `qa`: `columns: 1` or `terms: yes` (glossary)
- `bullets`, `title`: `image` (image idea) beside the text; `title` with `visual: orbit` (`core`, `items`) or `cta`
- `bigtext`: `align: center` · `statement`: `icon`
- `cards`, `chart`, `columns`, `donut`, `versus`, `table`, `options`: `highlight` (number), plus `badge` for `versus`, `table`, `options`
- `columns`: `target` + `targetlabel` (target line) · `donut`: `centerlabel`
- `process`: `loop: yes` · `phases`: `current`, `bandtitle` + `band` · `pipeline`: `resulticon`
- `roadmap`: `today` + `todaylabel` · `stairs`: `current` + `todaylabel`
- `hub`, `device`, `mockup`: `side: left` · `device`, `media`: `frame: browser`

**Templates.** Every layout comes with ready-made templates, 155 in all. This guide contains their directory (id, layout with options, when to use it). For every content slide pick the matching template first and use its layout with these options instead of starting from an empty layout. With the offline file or MCP access, fetch its script – `archetyp('id')` or `presentation_catalog` (kind `templates`, `id`) – and adapt it. Always replace the sample data.

Icons – only these names: `add` · `api` · `apps` · `arrowBack` · `arrowDown` · `arrowForward` · `arrowUp` · `audit` · `award` · `bolt` · `box` · `brain` · `bug` · `building` · `calendar` · `call` · `camera` · `cancel` · `car` · `cart` · `certificate` · `chart` · `chat` · `check` · `checkCircle` · `checklist` · `chevronLeft` · `chevronRight` · `chip` · `clock` · `close` · `cloud` · `code` · `compass` · `construction` · `contrast` · `copy` · `darkMode` · `dashboard` · `database` · `delete` · `devices` · `doc` · `dot` · `download` · `edit` · `energy` · `error` · `euro` · `expand` · `eye` · `eyeOff` · `factory` · `feedback` · `filter` · `fingerprint` · `flag` · `folder` · `fullscreen` · `fullscreenExit` · `globe` · `grid` · `handshake` · `health` · `heart` · `help` · `history` · `home` · `hub` · `idea` · `image` · `info` · `insights` · `inspect` · `key` · `lab` · `language` · `law` · `layers` · `leaf` · `lightMode` · `link` · `lock` · `loop` · `mail` · `map` · `medical` · `mic` · `money` · `more` · `motion` · `move` · `northEast` · `notes` · `palette` · `panelClose` · `panelOpen` · `pause` · `person` · `phone` · `pie` · `pin` · `plane` · `play` · `policy` · `print` · `puzzle` · `question` · `quote` · `recycle` · `redo` · `remove` · `replay` · `robot` · `robotArm` · `rocket` · `route` · `save` · `saveAs` · `school` · `science` · `search` · `sensor` · `settings` · `shield` · `ship` · `slideshow` · `solar` · `sparkle` · `speed` · `star` · `target` · `team` · `terminal` · `text` · `thumb` · `timeline` · `tools` · `train` · `tree` · `trend` · `trendDown` · `trophy` · `truck` · `tune` · `undo` · `upload` · `userCheck` · `verified` · `video` · `warehouse` · `warning` · `water`

## Rules

1. One message per slide. `title` is a full sentence with a full stop (at most about 8 words), `subtitle` the second line.
2. Lists with 3–5 entries, short texts (at most about 14 words).
3. **Variety:** plan first – shape and layout per slide (`4 · process · phases`), then write. Never the same layout twice in a row. No layout more than twice; above 16 slides at most the slide count ÷ 8 (rounded up) – `title`, `agenda`, `chapter`, `closing` excepted. At least three in five content slides with a different layout (10 content slides → at least 6 different ones). Every 4–6 slides a breather, alternating `statement`, `bigtext`, `quote` or `fullbleed`; chapters from 12 slides on.
4. About one slide per minute: 10 minutes → 10–12 slides, 20 minutes → 16–20 slides.
5. No invented numbers, quotes, names or sources. If something is missing: placeholder `[…]` and a hint in `notes`.
6. No HTML, no links, no file names. Images: `image:` with an image idea in one sentence – it becomes a placeholder the user replaces.
7. No emoji.
