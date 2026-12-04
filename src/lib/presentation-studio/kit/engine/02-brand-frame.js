/* Brand frame: custom CSS styles its own elements and keeps the look of the brand package (shared with the server) */
const BRAND_FONT_FAMILIES = [BRAND.fonts?.sans?.family, BRAND.fonts?.mono?.family].filter(Boolean).map(name => String(name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
const BRAND_FONT = new RegExp(`var\\(--kn-|\\b(inherit|initial|unset)\\b${BRAND_FONT_FAMILIES.map(name => `|${name}`).join('')}`, 'i');
const SURFACE_PROPS = /^(background(-color|-image|-blend-mode)?|color|color-scheme|filter|backdrop-filter|mix-blend-mode)$/;

/**
 * Removes colour/font token overrides (type sizes stay allowed), non-brand fonts and, on the slide itself
 * (top-level declarations or `&…` rules), background, text colour and filters. `root` = CSS scoped to a slide.
 */
function brandCss(source, root = true) {
  const issues = new Set();
  const declaration = (text, onRoot) => {
    const match = text.match(/^\s*([-\w]+)\s*:([\s\S]*)$/);
    if (!match) return text;
    const prop = match[1].toLowerCase();
    if (prop.startsWith('--kn-') && !prop.startsWith('--kn-size-')) issues.add('tokens');
    else if ((prop === 'font-family' || prop === 'font') && !BRAND_FONT.test(match[2])) issues.add('fonts');
    else if (onRoot && SURFACE_PROPS.test(prop)) issues.add('surface');
    else return text;
    return null;
  };
  const walk = (text, onRoot) => {
    let out = '';
    let part = '';
    let parens = 0;
    let quote = '';
    const flush = end => {
      const kept = part.trim() ? declaration(part, onRoot) : part;
      if (kept !== null) out += kept + end;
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
      } else if (ch === ';' && parens <= 0) flush(';');
      else if (ch === '{') {
        let depth = 1;
        let j = i + 1;
        for (; j < text.length && depth; j += 1) depth += text[j] === '{' ? 1 : text[j] === '}' ? -1 : 0;
        const inner = text.slice(i + 1, j - 1);
        const at = /^\s*@/.test(part);
        const frames = /^\s*@(-webkit-)?keyframes\b/i.test(part);
        const self = !at && part.split(',').some(sel => /^\s*&[^\s>+~]*\s*$/.test(sel));
        out += `${part}{${frames ? inner : walk(inner, at ? onRoot : self)}}`;
        part = '';
        i = j - 1;
      } else part += ch;
    }
    flush('');
    return out;
  };
  const css = walk(String(source || '').replace(/\/\*[\s\S]*?\*\//g, ''), root);
  return { css, issues: [...issues] };
}

