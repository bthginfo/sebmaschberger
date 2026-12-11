// Bridges between the editable text DOM and the rich text model: reading paragraphs back after native typing and
// mapping the browser selection to paragraph/offset positions.

import { fontFromCss } from "@/lib/flyers/fonts";
import { normalizeParagraphs, type TextPosition } from "@/lib/flyers/rich-text";
import type { Paragraph, TextRun, TextStyle } from "@/lib/flyers/schema";
import { editorPxToPt } from "@/lib/flyers/units";

const ZERO_WIDTH = /[​﻿]/g;
const BLOCKS = new Set(["P", "DIV", "LI", "H1", "H2", "H3", "H4", "BLOCKQUOTE", "UL", "OL"]);

function rgbToHex(value: string): string | undefined {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value.toLowerCase();
  const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(value);
  return match
    ? "#" +
        match
          .slice(1, 4)
          .map(part => Number(part).toString(16).padStart(2, "0"))
          .join("")
    : undefined;
}

/** Style an element adds when the browser created it (bold tags, copied inline styles). Our own spans carry data-pr. */
function foreignStyle(element: HTMLElement, into: Omit<TextRun, "text">) {
  const tag = element.tagName;
  if (tag === "B" || tag === "STRONG") into.weight = 700;
  if (tag === "I" || tag === "EM") into.italic = true;
  if (tag === "U") into.underline = true;
  if (tag === "FONT" && element.getAttribute("color"))
    into.color = rgbToHex(element.getAttribute("color")!) ?? into.color;
  const style = element.style;
  if (style.fontWeight) into.weight = style.fontWeight === "bold" ? 700 : Number(style.fontWeight) || into.weight;
  if (style.fontStyle) into.italic = style.fontStyle === "italic";
  if (style.textDecorationLine || style.textDecoration)
    into.underline = (style.textDecorationLine || style.textDecoration).includes("underline");
  if (style.color) into.color = rgbToHex(style.color) ?? into.color;
  if (style.fontSize?.endsWith("px")) into.size = Math.round(editorPxToPt(parseFloat(style.fontSize)) * 10) / 10;
  if (style.fontFamily) into.font = fontFromCss(style.fontFamily) ?? into.font;
}

/**
 * Reads the paragraphs from the editable DOM. Text in our own spans keeps the run style it was rendered with
 * (`rendered`), text the browser placed elsewhere takes the styles of its wrappers.
 */
export function readParagraphs(
  root: HTMLElement,
  rendered: Paragraph[],
  base: TextStyle,
): { paragraphs: Paragraph[]; foreign: boolean } {
  const paragraphs: Paragraph[] = [];
  let foreign = false;
  let current: Paragraph | null = null;
  const settingsOf = (block: Element | null) => {
    const index = Number(block?.getAttribute("data-p"));
    const source = Number.isInteger(index) ? rendered[index] : (paragraphs.at(-1) ?? rendered[0]);
    return source
      ? { ...(source.align ? { align: source.align } : {}), ...(source.list ? { list: source.list } : {}) }
      : {};
  };
  const start = (block: Element | null) => {
    current = { ...settingsOf(block), runs: [] };
    paragraphs.push(current);
  };
  const walk = (node: Node, style: Omit<TextRun, "text">, block: Element | null) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.textContent ?? "").replace(ZERO_WIDTH, "");
      if (!current) start(block);
      if (text) current!.runs.push({ ...style, text });
      if (!node.parentElement?.hasAttribute("data-pr")) foreign = true;
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    if (node.hasAttribute("data-marker-of")) return;
    if (node.tagName === "BR") {
      if (!current) start(block);
      // A <br> ends a line only when more content of the same block follows.
      let next: Node | null = node;
      let more = false;
      while (next && next !== block && !more) {
        let sibling = next.nextSibling;
        while (sibling) {
          if (
            (sibling.textContent ?? "").replace(ZERO_WIDTH, "").length ||
            (sibling instanceof HTMLElement && sibling.querySelector?.("br"))
          ) {
            more = true;
            break;
          }
          sibling = sibling.nextSibling;
        }
        next = next.parentNode;
      }
      if (more) current!.runs.push({ ...style, text: "\n" });
      return;
    }
    if (BLOCKS.has(node.tagName)) {
      if (node.tagName !== "P" || !node.hasAttribute("data-p")) foreign = true;
      start(node);
      for (const child of Array.from(node.childNodes)) walk(child, style, node);
      current = null;
      return;
    }
    let next = style;
    const pr = node.getAttribute("data-pr");
    if (pr) {
      const [p, r] = pr.split(".").map(Number);
      const run = rendered[p]?.runs[r];
      if (run) {
        const { text: _text, ...overrides } = run;
        next = overrides;
      }
    } else {
      next = { ...style };
      foreignStyle(node, next);
      foreign = true;
    }
    for (const child of Array.from(node.childNodes)) walk(child, next, block);
  };
  for (const child of Array.from(root.childNodes)) {
    if (child instanceof HTMLElement && BLOCKS.has(child.tagName)) walk(child, {}, child);
    else {
      if (!current) {
        start(null);
        foreign = true;
      }
      walk(child, {}, null);
    }
  }
  for (const paragraph of paragraphs) if (!paragraph.runs.length) paragraph.runs.push({ text: "" });
  return { paragraphs: normalizeParagraphs(paragraphs, base), foreign };
}

/** Blocks of the editable root in order: our paragraphs, or any block the browser inserted. */
function blocks(root: HTMLElement): HTMLElement[] {
  return Array.from(root.children).filter((child): child is HTMLElement => child instanceof HTMLElement);
}

/** Characters before a DOM point inside a block (text without zero-width spaces, a counted <br> as line break). */
function offsetIn(block: HTMLElement, node: Node, offset: number): number {
  let count = 0;
  let done = false;
  const target = node.nodeType === Node.TEXT_NODE ? node : (node.childNodes[offset] ?? null);
  const visit = (current: Node) => {
    if (done) return;
    if (current === target && current.nodeType !== Node.TEXT_NODE) {
      done = true;
      return;
    }
    if (current.nodeType === Node.TEXT_NODE) {
      const text = current.textContent ?? "";
      if (current === node) {
        count += text.slice(0, offset).replace(ZERO_WIDTH, "").length;
        done = true;
        return;
      }
      count += text.replace(ZERO_WIDTH, "").length;
      return;
    }
    if (current instanceof HTMLElement && current.hasAttribute("data-marker-of")) return;
    if (current instanceof HTMLElement && current.tagName === "BR") return;
    for (const child of Array.from(current.childNodes)) visit(child);
  };
  for (const child of Array.from(block.childNodes)) visit(child);
  return count;
}

export function domToPosition(root: HTMLElement, node: Node, offset: number): TextPosition | null {
  if (!root.contains(node)) return null;
  const list = blocks(root);
  if (node === root) {
    const p = Math.min(offset, list.length - 1);
    return {
      p: Math.max(0, p),
      o: offset >= list.length && list.length ? (list.at(-1)!.textContent ?? "").replace(ZERO_WIDTH, "").length : 0,
    };
  }
  const p = list.findIndex(block => block === node || block.contains(node));
  if (p < 0) return null;
  return { p, o: offsetIn(list[p], node, offset) };
}

export function readSelection(root: HTMLElement): { anchor: TextPosition; focus: TextPosition } | null {
  const selection = root.ownerDocument.getSelection();
  if (!selection || !selection.rangeCount || !selection.anchorNode || !selection.focusNode) return null;
  const anchor = domToPosition(root, selection.anchorNode, selection.anchorOffset);
  const focus = domToPosition(root, selection.focusNode, selection.focusOffset);
  return anchor && focus ? { anchor, focus } : null;
}

/** DOM point for a model position: inside a text node where possible, otherwise at the start of the block's run. */
export function positionToDom(root: HTMLElement, position: TextPosition): { node: Node; offset: number } | null {
  const list = blocks(root);
  const block = list[Math.max(0, Math.min(list.length - 1, position.p))];
  if (!block) return null;
  let remaining = position.o;
  let last: Text | null = null;
  const walker = root.ownerDocument.createTreeWalker(block, NodeFilter.SHOW_TEXT, {
    acceptNode: node =>
      node.parentElement?.closest("[data-marker-of]") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  });
  for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
    const length = node.data.length;
    last = node;
    if (remaining <= length) return { node, offset: remaining };
    remaining -= length;
  }
  if (last) return { node: last, offset: last.data.length };
  const span = block.querySelector("[data-pr]");
  return span ? { node: span, offset: 0 } : { node: block, offset: 0 };
}

export function writeSelection(root: HTMLElement, anchor: TextPosition, focus: TextPosition = anchor) {
  const start = positionToDom(root, anchor);
  const end = positionToDom(root, focus);
  const selection = root.ownerDocument.getSelection();
  if (!start || !end || !selection) return;
  selection.setBaseAndExtent(start.node, start.offset, end.node, end.offset);
}

/** A DOM range for a model range, e.g. to keep showing the selection while the inspector has the focus. */
export function rangeFor(root: HTMLElement, from: TextPosition, to: TextPosition): Range | null {
  const start = positionToDom(root, from);
  const end = positionToDom(root, to);
  if (!start || !end) return null;
  const range = root.ownerDocument.createRange();
  range.setStart(start.node, start.offset);
  range.setEnd(end.node, end.offset);
  return range;
}

/** Word boundaries around an offset in a paragraph, for formatting at a caret inside a word. */
export function wordAt(text: string, offset: number): [number, number] | null {
  const isWord = (character: string | undefined) => Boolean(character && /[\p{L}\p{N}_'’-]/u.test(character));
  if (!isWord(text[offset - 1]) || !isWord(text[offset])) return null;
  let start = offset;
  while (start > 0 && isWord(text[start - 1])) start--;
  let end = offset;
  while (end < text.length && isWord(text[end])) end++;
  return [start, end];
}
