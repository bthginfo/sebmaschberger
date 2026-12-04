/* Utilities: escaping, inline formatting, numbers, small DOM helpers. */
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, ch => ESC[ch]);

/** Inline Markdown subset → safe HTML: **strong**, _italic_, *accent*, ==mark==, `code`, line breaks. */
function fmt(value) {
  let html = esc(value);
  html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/(^|[^*\w])\*([^*\n]+)\*(?!\*)/g, '$1<em>$2</em>');
  html = html.replace(/(^|[^\w])_([^_\n]+?)_(?!\w)/g, '$1<i>$2</i>');
  html = html.replace(/==([^=\n]+)==/g, '<mark>$1</mark>');
  return html.replace(/\n/g, '<br>');
}

const LIST_LINE = /^\s*(?:([-•–*])|(\d{1,2})[.)])\s+(.*)$/;

/** Multi-line field: „- “ lines become a bullet list, „1. “ lines a numbered one (spans, so it fits inside any text element). */
function fmtBlock(value) {
  const lines = String(value ?? '').split('\n');
  if (!lines.some(line => LIST_LINE.test(line))) return fmt(value);
  let html = '';
  let list = '';
  for (const line of lines) {
    const item = line.match(LIST_LINE);
    if (item) {
      const kind = item[1] ? 'ul' : 'ol';
      if (list !== kind) html += `${list ? '</span>' : ''}<span class="kn-rt-${kind}">`;
      list = kind;
      html += `<span class="kn-rt-li">${fmt(item[3])}</span>`;
    } else if (list) {
      html += '</span>';
      list = '';
      if (line.trim()) html += fmt(line);
    } else html += `${html ? '<br>' : ''}${fmt(line)}`;
  }
  return html + (list ? '</span>' : '');
}

/** Body text: paragraphs, „### “ subheadings and lists as real blocks. */
function fmtProse(value) {
  const parts = [];
  for (const raw of String(value ?? '').split('\n')) {
    const item = raw.match(LIST_LINE);
    const last = parts[parts.length - 1];
    if (item) {
      const kind = item[1] ? 'ul' : 'ol';
      if (last && last.kind === kind) last.items.push(item[3]);
      else parts.push({ kind, items: [item[3]] });
    } else if (raw.trim()) {
      const head = raw.trim().match(/^#{1,3}\s+(.+)$/);
      parts.push(head ? `<h3 class="kn-rt-h">${fmt(head[1])}</h3>` : `<p>${fmt(raw.trim())}</p>`);
    }
  }
  return parts.map(part => (typeof part === 'string' ? part : `<${part.kind} class="kn-rt-${part.kind}">${part.items.map(text => `<li class="kn-rt-li">${fmt(text)}</li>`).join('')}</${part.kind}>`)).join('');
}

/** Edited DOM back to the inline Markdown subset (lists and subheadings as lines). */
function unfmt(node) {
  let out = '';
  const newline = () => (out && !out.endsWith('\n') ? '\n' : '');
  node.childNodes.forEach(child => {
    if (child.nodeType === 3) {
      out += child.nodeValue;
      return;
    }
    if (child.nodeType !== 1) return;
    const tag = child.tagName.toLowerCase();
    if (tag === 'svg' || child.hasAttribute('data-ui')) return;
    if (tag === 'br') {
      out += '\n';
      return;
    }
    const kind = tag === 'ul' || child.classList.contains('kn-rt-ul') ? 'ul' : tag === 'ol' || child.classList.contains('kn-rt-ol') ? 'ol' : '';
    if (kind) {
      let n = 0;
      const lines = Array.from(child.children)
        .filter(li => li.tagName === 'LI' || li.classList.contains('kn-rt-li'))
        .map(li => unfmt(li).replace(/\s*\n\s*/g, ' ').trim())
        .filter(Boolean)
        .map(text => `${kind === 'ul' ? '-' : `${(n += 1)}.`} ${text}`);
      if (lines.length) out += `${newline()}${lines.join('\n')}\n`;
      return;
    }
    const inner = unfmt(child);
    if (!inner.trim()) {
      out += inner;
      return;
    }
    if (tag === 'strong' || tag === 'b') out += `**${inner}**`;
    else if (tag === 'i') out += `_${inner}_`;
    else if (tag === 'em') out += `*${inner}*`;
    else if (tag === 'mark') out += `==${inner}==`;
    else if (tag === 'code') out += '`' + inner + '`';
    else if (/^h[1-6]$/.test(tag)) out += `${newline()}### ${inner.trim()}\n`;
    else if (tag === 'div' || tag === 'p') out += newline() + inner;
    else out += inner;
  });
  return out.replace(/\u00a0/g, ' ');
}

const uid = (len = 8) => Array.from(crypto.getRandomValues(new Uint8Array(len)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const pad = n => String(n).padStart(2, '0');
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function slug(text) {
  const map = { ä: 'ae', ö: 'oe', ü: 'ue', ß: 'ss', Ä: 'Ae', Ö: 'Oe', Ü: 'Ue' };
  return (
    String(text || 'Praesentation')
      .replace(/[äöüßÄÖÜ]/g, ch => map[ch])
      .replace(/[^\w\- ]+/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .slice(0, 80) || 'Praesentation'
  );
}

/** First number in a label ("1.200 t", "42 %", "3,5x"), honouring German separators. */
function parseNum(text, lang = 'de') {
  const match = String(text ?? '').match(/[-\u2212]?\d(?:[\d.,']*\d)?/);
  if (!match) return null;
  const raw = match[0].replace(/'/g, '').replace('\u2212', '-');
  const dots = (raw.match(/\./g) || []).length;
  const commas = (raw.match(/,/g) || []).length;
  let decimal = null;
  if (dots && commas) decimal = raw.lastIndexOf('.') > raw.lastIndexOf(',') ? '.' : ',';
  else if (commas) decimal = lang === 'en' || commas > 1 ? null : ',';
  else if (dots) decimal = dots > 1 || (lang !== 'en' && /^-?\d{1,3}(\.\d{3})+$/.test(raw)) ? null : '.';
  let clean = raw;
  if (decimal === ',') clean = clean.replace(/\./g, '').replace(',', '.');
  else if (decimal === '.') clean = clean.replace(/,/g, '');
  else clean = clean.replace(/[.,]/g, '');
  const value = Number.parseFloat(clean);
  if (!Number.isFinite(value)) return null;
  const decimals = decimal ? raw.length - raw.lastIndexOf(decimal) - 1 : 0;
  return { value, decimals, start: match.index, end: match.index + match[0].length };
}

function formatNum(value, decimals, lang) {
  return value.toLocaleString(lang === 'en' ? 'en-US' : 'de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
}

function initials(name) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('');
}

function debounce(fn, ms) {
  let timer = 0;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

function icon(name, extra = '') {
  const path = ICON_PATHS[ICON_ALIASES[name] || name] || ICON_PATHS.dot;
  return `<svg class="kn-i${extra ? ' ' + extra : ''}" viewBox="0 -960 960 960" aria-hidden="true"><path d="${path}"/></svg>`;
}

/** Icon bound to a deck field, so the editor can swap it (icon library). */
const iconAt = (name, path, fallback = 'dot', extra = '') => icon(name || fallback, extra).replace('<svg ', `<svg data-icon-path="${path}" `);

/** Strips scripts, handlers, unsafe URLs and outside resources from custom HTML. */
const BLOCKED_TAGS = new Set(['script', 'iframe', 'object', 'embed', 'applet', 'portal', 'link', 'meta', 'base', 'form', 'input', 'textarea', 'select', 'frame', 'frameset', 'noscript', 'template', 'audio', 'source', 'track']);
const DROPPED_ATTRS = new Set(['srcdoc', 'formaction', 'action', 'srcset', 'imagesrcset', 'ping', 'background', 'lowsrc', 'dynsrc', 'manifest']);
function sanitizeTree(root) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT);
  const remove = [];
  for (let el = walker.nextNode(); el; el = walker.nextNode()) {
    const tag = el.tagName.toLowerCase();
    if (BLOCKED_TAGS.has(tag) || (/^(animate|set)$/.test(tag) && /href/i.test(el.getAttribute('attributeName') || ''))) {
      remove.push(el);
      continue;
    }
    if (tag === 'style') el.textContent = sanitizeCss(el.textContent);
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim();
      if (name.startsWith('on') || DROPPED_ATTRS.has(name)) el.removeAttribute(attr.name);
      else if (name === 'href' && tag === 'a') {
        if (!/^(https?:|mailto:|#)/i.test(value)) el.removeAttribute(attr.name);
        else if (!value.startsWith('#')) {
          el.setAttribute('target', '_blank');
          el.setAttribute('rel', 'noopener noreferrer');
        }
      } else if (['src', 'href', 'xlink:href', 'poster', 'data'].includes(name) && !SAFE_RESOURCE.test(value)) el.removeAttribute(attr.name);
      else if (name === 'style') {
        if (/expression\(|javascript:|behavior\s*:/i.test(value)) el.removeAttribute(attr.name);
        else {
          const clean = brandCss(/url\(/i.test(value) ? cleanCssUrls(attr.value) : attr.value, false).css;
          if (clean !== attr.value) el.setAttribute(attr.name, clean);
        }
      }
    }
  }
  remove.forEach(el => el.remove());
  return root;
}

function sanitizeCss(css) {
  return cleanCssUrls(
    String(css || '')
      .replace(/@import[^;]*;?/gi, '')
      .replace(/expression\s*\(/gi, '(')
      .replace(/javascript:/gi, '')
      .replace(/<\/?style/gi, ''),
  );
}

