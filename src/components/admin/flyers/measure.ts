// Measures text boxes in the browser for the PDF: every word at the position and on the line the editor shows it.
// The boxes are laid out offscreen with the same markup and fonts as on the canvas, without zoom or rotation.

import { cssFamily } from "@/lib/flyers/fonts";
import { resolveRun, type RunStyle } from "@/lib/flyers/rich-text";
import type { MeasuredChunk, MeasuredDecoration, MeasuredText } from "@/lib/flyers/pdf-render";
import type { TextElement } from "@/lib/flyers/schema";
import { textHtml, textRootCss } from "@/lib/flyers/text-html";
import { EDITOR_PX_PER_MM as S, ptToEditorPx } from "@/lib/flyers/units";

const SPACE = /[\s​﻿]/;

/** Distance from the top of a text box (as Range rects report it) to the baseline, per font face and size. */
const ascents = new Map<string, number>();
function ascentPx(host: HTMLElement, style: RunStyle): number {
  const size = ptToEditorPx(style.size);
  const key = `${style.font}|${style.weight}|${style.italic}|${size}`;
  const cached = ascents.get(key);
  if (cached !== undefined) return cached;
  const probe = document.createElement("div");
  probe.style.cssText = "position:absolute;left:0;top:0;white-space:nowrap;line-height:normal";
  const span = document.createElement("span");
  span.style.cssText = `font-family:${cssFamily(style.font)};font-weight:${style.weight};font-style:${style.italic ? "italic" : "normal"};font-size:${size}px;font-kerning:normal;font-variant-ligatures:none`;
  span.textContent = "H";
  const marker = document.createElement("span");
  marker.style.cssText = "display:inline-block;width:1px;height:0;vertical-align:baseline";
  span.appendChild(marker);
  probe.appendChild(span);
  host.appendChild(probe);
  const range = document.createRange();
  range.setStart(span.firstChild!, 0);
  range.setEnd(span.firstChild!, 1);
  const value = marker.getBoundingClientRect().bottom - range.getBoundingClientRect().top;
  probe.remove();
  ascents.set(key, value);
  return value;
}

interface Glyph {
  char: string;
  left: number;
  right: number;
  baseline: number;
  style: RunStyle;
  run: string;
}

export function measureTextElement(element: TextElement, host: HTMLElement): MeasuredText {
  const box = document.createElement("div");
  Object.assign(box.style, textRootCss(element.style), {
    position: "absolute",
    left: "0",
    top: "0",
    width: `${element.w * S}px`,
  });
  box.innerHTML = textHtml(element, { markers: "inline" });
  host.appendChild(box);
  try {
    const origin = box.getBoundingClientRect();
    const glyphs: Glyph[] = [];
    const range = document.createRange();
    const collect = (node: Text, style: RunStyle, run: string) => {
      const text = node.data;
      for (let index = 0; index < text.length; index++) {
        const code = text.codePointAt(index)!;
        const length = code > 0xffff ? 2 : 1;
        const char = text.slice(index, index + length);
        range.setStart(node, index);
        range.setEnd(node, index + length);
        const rects = range.getClientRects();
        const rect = rects[rects.length - 1] ?? range.getBoundingClientRect();
        if (rect && (rect.width > 0 || !SPACE.test(char)))
          glyphs.push({
            char,
            left: rect.left - origin.left,
            right: rect.right - origin.left,
            baseline: rect.top - origin.top + ascentPx(host, style),
            style,
            run,
          });
        index += length - 1;
      }
    };
    const markers: MeasuredChunk[] = [];
    box.querySelectorAll<HTMLElement>("p[data-p]").forEach(block => {
      const p = Number(block.dataset.p);
      const paragraph = element.paragraphs[p];
      const marker = block.querySelector<HTMLElement>("[data-marker-of]");
      if (marker?.firstChild) {
        const style = resolveRun(element.style, paragraph.runs[0]);
        range.selectNodeContents(marker);
        const rect = range.getBoundingClientRect();
        // The marker is placed on the first line; its baseline comes from the first measured glyph of the paragraph.
        markers.push({
          text: marker.textContent ?? "",
          x: (rect.left - origin.left) / S,
          baseline: (rect.top - origin.top + ascentPx(host, style)) / S,
          style,
        });
      }
      block.querySelectorAll<HTMLElement>("[data-pr]").forEach(span => {
        const [, r] = (span.dataset.pr ?? "0.0").split(".").map(Number);
        const style = resolveRun(element.style, paragraph.runs[r] ?? paragraph.runs[0]);
        span.childNodes.forEach(child => {
          if (child.nodeType === Node.TEXT_NODE) collect(child as Text, style, `${p}.${r}`);
        });
      });
    });
    // Lines: glyphs that share a baseline (within half a pixel) in reading order.
    const lines: Glyph[][] = [];
    for (const glyph of glyphs) {
      const line = lines.at(-1);
      if (line && Math.abs(line[0].baseline - glyph.baseline) < 0.75 && glyph.left >= line.at(-1)!.left - 0.5)
        line.push(glyph);
      else if (line && Math.abs(line[0].baseline - glyph.baseline) < 0.75 && SPACE.test(glyph.char)) line.push(glyph);
      else lines.push([glyph]);
    }
    const chunks: MeasuredChunk[] = [];
    const underlines: MeasuredDecoration[] = [];
    for (const line of lines) {
      const baseline = Math.max(...line.map(glyph => glyph.baseline)) / S;
      let chunk: { text: string; x: number; run: string; style: RunStyle } | null = null;
      let decoration: { x1: number; x2: number; style: RunStyle } | null = null;
      const flush = () => {
        if (chunk) chunks.push({ text: chunk.text, x: chunk.x / S, baseline, style: chunk.style });
        chunk = null;
      };
      const flushDecoration = () => {
        if (decoration && decoration.x2 > decoration.x1)
          underlines.push({ x1: decoration.x1 / S, x2: decoration.x2 / S, baseline, style: decoration.style });
        decoration = null;
      };
      // Trailing spaces at the end of a line are not underlined.
      let lastInk = line.length - 1;
      while (lastInk >= 0 && SPACE.test(line[lastInk].char)) lastInk--;
      line.forEach((glyph, index) => {
        const space = SPACE.test(glyph.char);
        if (space || chunk?.run !== glyph.run) flush();
        if (!space) {
          // A soft hyphen is invisible unless the line breaks after it; then it prints as a hyphen.
          const char = glyph.char === "­" ? (index === lastInk ? "-" : "") : glyph.char;
          if (char) {
            if (!chunk) chunk = { text: "", x: glyph.left, run: glyph.run, style: glyph.style };
            chunk.text += char;
          }
        }
        if (glyph.style.underline && index <= lastInk) {
          if (
            decoration &&
            decoration.style.color === glyph.style.color &&
            decoration.style.size === glyph.style.size &&
            decoration.style.font === glyph.style.font
          )
            decoration.x2 = glyph.right;
          else {
            flushDecoration();
            decoration = { x1: glyph.left, x2: glyph.right, style: glyph.style };
          }
        } else flushDecoration();
      });
      flush();
      flushDecoration();
    }
    for (const marker of markers) chunks.push(marker);
    return { chunks, underlines, height: box.getBoundingClientRect().height / S, lines: lines.length };
  } finally {
    box.remove();
  }
}

/** A hidden, unscaled layer for measuring. */
export function measurementHost(): HTMLElement {
  const host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:-20000px;top:0;visibility:hidden;pointer-events:none;contain:layout style";
  document.body.appendChild(host);
  return host;
}
