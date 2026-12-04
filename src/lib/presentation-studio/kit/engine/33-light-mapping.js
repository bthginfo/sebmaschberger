/* Light mode: maps the colours of dark-stage CSS to their light counterparts, at runtime for custom slide CSS, inline
   styles and SVG colours. The pairs come from the brand package (dark token → light token of the same role). */
const brandRgb = (mode, key) => {
  const value = BRAND.colors && BRAND.colors[mode] && BRAND.colors[mode][key];
  const rgba = value ? parseCssColor(String(value)) : null;
  return rgba ? rgba.slice(0, 3).map(Math.round) : null;
};
const brandHex = (mode, key) => {
  const rgb = brandRgb(mode, key);
  return rgb ? rgb.map(v => v.toString(16).padStart(2, '0')).join('') : null;
};
const LIGHT_INK = brandRgb('light', 'ink') || [20, 24, 32];
// Exact brand pairs first; everything else follows the generic rules in lightColor().
const LIGHT_PAIRS = (() => {
  const out = {};
  for (const key of ['accent', 'accentStrong', 'accentPale', 'success', 'info', 'warning', 'danger']) {
    const dark = brandRgb('dark', key);
    const light = brandRgb('light', key);
    if (dark && light && !out[dark.join(',')]) out[dark.join(',')] = light;
  }
  return out;
})();
const LIGHT_COLOR_RE = /#[\da-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)|\b(?:white|black)\b/gi;
const LIGHT_COLOR_TEST = new RegExp(LIGHT_COLOR_RE.source, 'i');

function parseCssColor(text) {
  const value = text.trim().toLowerCase();
  if (value === 'white') return [255, 255, 255, 1];
  if (value === 'black') return [0, 0, 0, 1];
  const hex = value.match(/^#([\da-f]{3,8})$/);
  if (hex) {
    let h = hex[1];
    if (h.length === 3 || h.length === 4) h = h.replace(/./g, ch => ch + ch);
    if (h.length !== 6 && h.length !== 8) return null;
    const n = [0, 2, 4, 6].map(i => Number.parseInt(h.slice(i, i + 2) || 'ff', 16));
    return [n[0], n[1], n[2], n[3] / 255];
  }
  const fn = value.match(/^(rgba?|hsla?)\(([^)]*)\)$/);
  if (!fn || /var\(|calc\(/.test(fn[2])) return null;
  const parts = fn[2].split(/[\s,/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  const num = (part, scale) => (part.endsWith('%') ? (Number.parseFloat(part) / 100) * scale : Number.parseFloat(part));
  const alpha = parts[3] === undefined ? 1 : num(parts[3], 1);
  if (fn[1].startsWith('rgb')) return [num(parts[0], 255), num(parts[1], 255), num(parts[2], 255), alpha];
  const [r, g, b] = hslToRgb(Number.parseFloat(parts[0]), num(parts[1], 1), num(parts[2], 1));
  return [r, g, b, alpha];
}

function rgbToHsl(r, g, b) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  const h = max === R ? (G - B) / d + (G < B ? 6 : 0) : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h, s, l) {
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}

const cssRgba = ([r, g, b, a]) => {
  const c = [r, g, b].map(v => Math.round(Math.max(0, Math.min(255, v))));
  const alpha = Math.round(Math.max(0, Math.min(1, a)) * 1000) / 1000;
  return alpha >= 1 ? `#${c.map(v => v.toString(16).padStart(2, '0')).join('')}` : `rgba(${c.join(',')},${alpha})`;
};

/**
 * One colour from the dark stage, mapped for a light slide. kind: 'fg' (text, lines, icons), 'bg' (surfaces),
 * 'shadow' (shadows and glows). accentSurface: the same rule paints an accent-coloured surface.
 */
function lightColor(text, kind = 'fg', accentSurface = false, tokenInk = false) {
  const rgba = parseCssColor(text);
  if (!rgba) return text;
  const [r, g, b, a] = rgba;
  const [h, s, l] = rgbToHsl(r, g, b);
  const pair = LIGHT_PAIRS[[r, g, b].map(Math.round).join(',')];
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  const pale = !pair && l >= 0.7 && chroma <= 70;
  // Deep, muted blues paint the dark stage's feature surfaces (hub cores, avatars, highlight cards).
  const deepBlue = !pair && kind === 'bg' && l <= 0.46 && chroma <= 130 && h >= 195 && h <= 235;
  const dark = deepBlue || (l <= 0.27 && (chroma <= 120 || l <= 0.2));
  if (kind === 'shadow') {
    if (dark) return cssRgba([...LIGHT_INK, a * 0.35]);
    if (pale) return cssRgba([...LIGHT_INK, Math.min(a, 0.2)]);
    if (pair || (s > 0.35 && l > 0.5)) return cssRgba([...mapSaturated(r, g, b, h, s, l), a * 0.5]);
    return text;
  }
  if (pale) {
    // White text, lines and glass on the dark stage turn navy; solid white surfaces stay white, white text on blue stays white.
    if (kind === 'bg' && a >= 0.9) return text;
    // On solid blue the rule also sets --kn-ink to white; going through the token lets a later rule that removes the blue reset it.
    if (kind === 'fg' && accentSurface === 'solid') return tokenInk && a >= 0.99 ? 'var(--kn-ink)' : text;
    // Text follows the ink token: navy on the slide, white inside solid blue surfaces (see WHITE_INK).
    if (tokenInk) return a >= 0.99 ? 'var(--kn-ink)' : `color-mix(in srgb, var(--kn-ink) ${Math.round(a * 100)}%, transparent)`;
    return cssRgba([...LIGHT_INK, a]);
  }
  if (dark) {
    // Navy surfaces turn into light, slightly tinted ones; the darker the original, the lighter the result.
    if (kind === 'bg') return a >= 0.9 ? cssRgba([...hslToRgb(h, Math.min(s, 0.6) * 0.6, 0.985 - l * 0.35), 1]) : cssRgba([255, 255, 255, Math.min(1, a + 0.1)]);
    return kind === 'fg' && accentSurface ? cssRgba([255, 255, 255, a]) : text;
  }
  if (pair || (s > 0.35 && l > 0.5)) {
    if (kind === 'bg' && a < 0.9) return cssRgba([r, g, b, a * 0.55]);
    return cssRgba([...mapSaturated(r, g, b, h, s, l), a]);
  }
  return text;
}

function mapSaturated(r, g, b, h, s, l) {
  const pair = LIGHT_PAIRS[[r, g, b].map(Math.round).join(',')];
  if (pair) return pair;
  return hslToRgb(h, Math.min(1, s * 1.05), Math.max(0.26, Math.min(0.42, 0.92 - l * 0.75)));
}

const LIGHT_KIND = prop => {
  if (/^(background|background-color|background-image|border-image(-source)?)$/.test(prop)) return 'bg';
  if (/^(box-shadow|text-shadow|filter)$/.test(prop)) return 'shadow';
  if (/^(color|fill|stroke|stop-color|flood-color|lighting-color|caret-color|accent-color|outline(-color)?|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?(-color)?|column-rule(-color)?|text-decoration(-color)?|text-emphasis(-color)?|-webkit-text-stroke(-color)?|-webkit-text-fill-color)$/.test(prop)) return 'fg';
  if (prop.startsWith('--') && !prop.startsWith('--kn-')) return 'fg';
  return '';
};

/** Maps the colours inside one declaration value (url(...) contents stay untouched). */
function lightValue(prop, value, accentSurface = false, kindOverride = '') {
  const kind = LIGHT_KIND(prop) && (kindOverride || LIGHT_KIND(prop));
  if (!kind || !value) return value;
  const tokenInk = prop === 'color' && kind === 'fg';
  return value
    .split(/(url\([^)]*\))/i)
    .map(part => (/^url\(/i.test(part) ? part : part.replace(LIGHT_COLOR_RE, color => lightColor(color, kind, accentSurface, tokenInk))))
    .join('');
}

// Accent-coloured surfaces (tokens or the literal dark accent colours of the brand).
const ACCENT_SURFACE_RE = (() => {
  const keys = ['accent', 'accentStrong', 'accentPale'];
  const hex = keys.map(key => brandHex('dark', key)).filter(Boolean);
  const rgb = keys.map(key => brandRgb('dark', key)).filter(Boolean);
  const literal = [hex.length ? `#(${hex.join('|')})\\b` : '', ...rgb.map(([r, g]) => `rgba?\\(\\s*${r}\\s*,\\s*${g}\\s*,`)].filter(Boolean);
  return new RegExp([`var\\(--kn-(accent|accent-strong|accent-pale|chart-[12])\\)`, ...literal].join('|'), 'i');
})();
// Solid action/brand surfaces (no transparency): on light slides their text and soft tones turn white.
const SOLID_ACCENT_RE = (() => {
  const hex = [['dark', 'action'], ['dark', 'brand'], ['dark', 'actionHover'], ['light', 'actionHover']].map(([mode, key]) => brandHex(mode, key)).filter(Boolean);
  return new RegExp([`var\\(--kn-(blue|blue-hover|brand|accent|accent-strong|accent-pale|chart-[12])\\)`, hex.length ? `#(${[...new Set(hex)].join('|')})\\b` : ''].filter(Boolean).join('|'), 'i');
})();
const WHITE_INK = '--kn-ink:#fff;--kn-soft:rgba(255,255,255,.86);--kn-muted:rgba(255,255,255,.72);--kn-faint:rgba(255,255,255,.5)';
// A rule that gives a solid-blue element another background hands the ink tokens back to the surroundings.
const INHERIT_INK = '--kn-ink:inherit;--kn-soft:inherit;--kn-muted:inherit;--kn-faint:inherit';
const solidAccent = decls => decls.some(([prop, value]) => LIGHT_KIND(prop) === 'bg' && SOLID_ACCENT_RE.test(value) && !/transparent|\bnone\b|rgba?\([^)]*,\s*0?\.\d+\s*\)/.test(value));
const otherBackground = decls => decls.some(([prop, value]) => LIGHT_KIND(prop) === 'bg' && !SOLID_ACCENT_RE.test(value));

/** Classes of the subject (last compound) of every selector in a list. */
function subjectClasses(selector) {
  const out = [];
  for (const part of selector.split(',')) {
    const subject = part.trim().split(/[\s>+~]+/).pop() || '';
    for (const m of subject.replace(/\([^)]*\)/g, '').matchAll(/\.([-\w]+)/g)) if (!/^is-(in|now|past|gone)$/.test(m[1])) out.push(m[1]);
  }
  return out;
}

/** Changed declarations of one rule body (plain declarations only), or '' when nothing changes. */
function lightDecls(decls, resetInk = false) {
  // Gradient text paints its background as the letters: map it like text.
  const textClip = decls.some(([prop, value]) => /^(-webkit-)?background-clip$/.test(prop) && /\btext\b/.test(value));
  const solid = !textClip && solidAccent(decls);
  const accentSurface = solid ? 'solid' : decls.some(([prop, value]) => LIGHT_KIND(prop) === 'bg' && ACCENT_SURFACE_RE.test(value));
  let shorthand = false;
  const mapped = decls
    .map(([prop, value]) => {
      // Lightening blends vanish on white: they darken instead.
      if (/^(mix|background)-blend-mode$/.test(prop) && /\b(screen|lighten|color-dodge|plus-lighter)\b/.test(value)) return `${prop}:${value.replace(/\b(screen|lighten|color-dodge|plus-lighter)\b/g, m => (m === 'lighten' ? 'darken' : 'multiply'))}`;
      const mapped = lightValue(prop, value, accentSurface, textClip && LIGHT_KIND(prop) === 'bg' ? 'fg' : '');
      if (mapped !== value) {
        if (prop === 'background') shorthand = true;
        return `${prop}:${mapped}`;
      }
      // A repeated shorthand resets the longhands that followed it in the original rule.
      return shorthand && /^(-webkit-)?background-/.test(prop) ? `${prop}:${value}` : '';
    })
    .filter(Boolean);
  if (solid) mapped.push(decls.some(([prop]) => prop === 'color') ? WHITE_INK : `${WHITE_INK};color:var(--kn-ink)`);
  else if (resetInk && !textClip && otherBackground(decls)) mapped.push(INHERIT_INK);
  return mapped.join(';');
}

/** The selector with ":where(.kn-mode-light, .kn-mode-light *)" on its subject: same specificity, matches only on light slides. */
function lightSelector(selector) {
  const parts = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const ch = selector[i];
    if (ch === '(' || ch === '[') depth += 1;
    else if (ch === ')' || ch === ']') depth -= 1;
    else if (ch === ',' && depth === 0) {
      parts.push(selector.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(selector.slice(start));
  return parts
    .map(part => part.trim())
    .filter(part => part && !/^(:root|html|body)\b/i.test(part) && !/:where\(\.kn-mode-light/.test(part))
    .map(part => {
      let depthBack = 0;
      let subject = 0;
      for (let i = part.length - 1; i >= 0; i -= 1) {
        const ch = part[i];
        if (ch === ')' || ch === ']') depthBack += 1;
        else if (ch === '(' || ch === '[') depthBack -= 1;
        else if (depthBack === 0 && /[\s>+~]/.test(ch)) {
          subject = i + 1;
          break;
        }
      }
      const tail = part.slice(subject);
      let cut = tail.length;
      let d = 0;
      for (let i = 0; i < tail.length; i += 1) {
        const ch = tail[i];
        if (ch === '(' || ch === '[') d += 1;
        else if (ch === ')' || ch === ']') d -= 1;
        else if (d === 0 && ch === ':' && (tail[i + 1] === ':' || /^:(before|after|first-line|first-letter)\b/i.test(tail.slice(i)))) {
          cut = i;
          break;
        }
      }
      return `${part.slice(0, subject)}${tail.slice(0, cut)}:where(.kn-mode-light, .kn-mode-light *)${tail.slice(cut)}`;
    })
    .join(', ');
}

/** Adds a light twin right after every rule that uses colour literals, so the cascade order stays the same. */
function lightCss(source) {
  // Pass 1 collects the classes of solid-blue surfaces; pass 2 writes the twins and resets the ink where such a class gets another background.
  const solidClasses = new Set();
  let collecting = true;
  const walk = text => {
    let out = '';
    let part = '';
    let parens = 0;
    let quote = '';
    const decls = [];
    let rules = '';
    const flush = () => {
      const match = part.match(/^\s*([-\w]+)\s*:([\s\S]*)$/);
      if (match) decls.push([match[1].toLowerCase(), match[2].trim()]);
      if (part.trim()) out += `${part.trim()};`;
      part = '';
    };
    for (let i = 0; i < text.length; i += 1) {
      const ch = text[i];
      if (quote) {
        part += ch;
        if (ch === quote && text[i - 1] !== '\\') quote = '';
      } else if (ch === '"' || ch === "'") {
        quote = ch;
        part += ch;
      } else if (ch === '(' || ch === ')') {
        parens += ch === '(' ? 1 : -1;
        part += ch;
      } else if (ch === ';' && parens <= 0) flush();
      else if (ch === '{') {
        let depth = 1;
        let j = i + 1;
        let q = '';
        for (; j < text.length && depth; j += 1) {
          const c = text[j];
          if (q) {
            if (c === q && text[j - 1] !== '\\') q = '';
          } else if (c === '"' || c === "'") q = c;
          else depth += c === '{' ? 1 : c === '}' ? -1 : 0;
        }
        const inner = text.slice(i + 1, j - 1);
        const prelude = part.trim();
        part = '';
        i = j - 1;
        if (/^@(media|supports|container|layer|document)\b/i.test(prelude)) rules += `${prelude}{${walk(inner).css}}`;
        else if (prelude.startsWith('@')) rules += `${prelude}{${inner}}`;
        else {
          const body = walk(inner);
          rules += `${prelude}{${body.css}}`;
          if (collecting) {
            if (solidAccent(body.decls)) subjectClasses(prelude).forEach(name => solidClasses.add(name));
          } else {
            const resetInk = subjectClasses(prelude).some(name => solidClasses.has(name));
            const changed = lightDecls(body.decls, resetInk);
            const selector = changed && lightSelector(prelude);
            if (selector) rules += `${selector}{${changed}}`;
          }
        }
      } else if (ch === '}') {
        /* stray brace: ignore */
      } else part += ch;
    }
    if (part.trim()) flush();
    return { css: out + rules, decls };
  };
  const clean = String(source || '').replace(/\/\*[\s\S]*?\*\//g, '');
  walk(clean);
  collecting = false;
  const result = walk(clean);
  // Top-level declarations (inside a slide scope) get a twin on the slide itself.
  const top = lightDecls(result.decls);
  return top ? `${result.css}&:where(.kn-mode-light){${top}}` : result.css;
}

/** Inline styles and SVG colour attributes of a rendered light slide. */
function lightInline(root) {
  root.querySelectorAll('[style]').forEach(node => {
    const style = node.getAttribute('style');
    const decls = style.split(/;(?![^(]*\))/).map(chunk => chunk.match(/^\s*([-\w]+)\s*:([\s\S]*)$/)).filter(Boolean).map(m => [m[1].toLowerCase(), m[2].trim()]);
    const textClip = decls.some(([prop, value]) => /^(-webkit-)?background-clip$/.test(prop) && /\btext\b/.test(value));
    const solid = !textClip && solidAccent(decls) && !style.includes('--kn-ink:#fff');
    if (!LIGHT_COLOR_TEST.test(style) && !solid) return;
    const accentSurface = solid ? 'solid' : decls.some(([prop, value]) => LIGHT_KIND(prop) === 'bg' && ACCENT_SURFACE_RE.test(value));
    const ink = solid ? `;${WHITE_INK}${decls.some(([prop]) => prop === 'color') ? '' : ';color:#fff'}` : '';
    node.setAttribute('style', decls.map(([prop, value]) => `${prop}:${lightValue(prop, value, accentSurface, textClip && LIGHT_KIND(prop) === 'bg' ? 'fg' : '')}`).join(';') + ink);
  });
  root.querySelectorAll('[fill], [stroke], [stop-color], [flood-color]').forEach(node => {
    for (const attr of ['fill', 'stroke', 'stop-color', 'flood-color']) {
      const value = node.getAttribute(attr);
      if (value) {
        const mapped = lightValue(attr, value);
        if (mapped !== value) node.setAttribute(attr, mapped);
      }
    }
  });
}

