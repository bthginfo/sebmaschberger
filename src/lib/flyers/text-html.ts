// HTML of a text box at the editor's base scale. The same markup is shown on the canvas, edited in place and measured
// for the PDF, so the line breaks of all three agree.

import { cssFamily } from "./fonts";
import { listNumbers, paragraphText, resolveRun, type RunStyle } from "./rich-text";
import type { Paragraph, TextElement, TextStyle } from "./schema";
import { ptToEditorPx } from "./units";

const escapeHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const px = (value: number) => `${Math.round(value * 1000) / 1000}px`;

/** Hanging indent of list paragraphs relative to the type size of their first run. */
export const LIST_INDENT_EM = 1.15;
export const listMarker = (kind: Paragraph["list"], number?: number) =>
  kind === "number" ? `${number ?? 1}.` : kind === "dash" ? "–" : "•";

export function runCss(style: RunStyle): string {
  return [
    `font-family:${cssFamily(style.font)}`,
    `font-weight:${style.weight}`,
    `font-style:${style.italic ? "italic" : "normal"}`,
    `font-size:${px(ptToEditorPx(style.size))}`,
    `color:${style.color}`,
    `letter-spacing:${px((ptToEditorPx(style.size) * style.tracking) / 1000)}`,
    `text-decoration:${style.underline ? "underline" : "none"}`,
  ].join(";");
}

/** Styles of the box itself; the paragraphs inherit line height and wrapping rules. */
export function textRootCss(style: TextStyle): Record<string, string> {
  return {
    lineHeight: String(style.lineHeight),
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    wordBreak: "normal",
    hyphens: "manual",
    fontKerning: "normal",
    fontVariantLigatures: "none",
    fontSynthesis: "none",
    textRendering: "geometricPrecision",
    fontFamily: cssFamily(style.font),
    fontSize: px(ptToEditorPx(style.size)),
    color: style.color,
  };
}

export interface TextHtmlOptions {
  /** "css": list markers are drawn by a ::before rule (editor). "inline": as spans, so they can be measured. */
  markers?: "css" | "inline";
}

export function textHtml(element: Pick<TextElement, "style" | "paragraphs">, options: TextHtmlOptions = {}): string {
  const { style, paragraphs } = element;
  const numbers = listNumbers(paragraphs);
  const spaceAfter = px(ptToEditorPx(style.spaceAfter));
  return paragraphs
    .map((paragraph, index) => {
      const first = resolveRun(style, paragraph.runs[0]);
      const firstPx = ptToEditorPx(first.size);
      const indent = paragraph.list ? firstPx * LIST_INDENT_EM : 0;
      const align = paragraph.align ?? style.align;
      const css = [
        `text-align:${align}`,
        `margin:0 0 ${index === paragraphs.length - 1 ? "0" : spaceAfter} 0`,
        `font-family:${cssFamily(first.font)}`,
        `font-weight:${first.weight}`,
        `font-style:${first.italic ? "italic" : "normal"}`,
        `font-size:${px(firstPx)}`,
        `color:${first.color}`,
      ];
      if (indent) css.push(`padding-left:${px(indent)}`, `--fp-indent:${px(indent)}`);
      const marker = paragraph.list ? listMarker(paragraph.list, numbers[index]) : "";
      const attributes = `data-p="${index}" style="${escapeHtml(css.join(";"))}"${marker ? ` data-marker="${escapeHtml(marker)}"` : ""}`;
      const markerHtml =
        marker && options.markers === "inline"
          ? `<span data-marker-of="${index}" style="display:inline-block;width:${px(indent)};margin-left:-${px(indent)};text-decoration:none">${escapeHtml(marker)}</span>`
          : "";
      const text = paragraphText(paragraph);
      // An empty paragraph keeps a zero-width space in its run, so the caret and typed text stay inside the styled span.
      const runs = paragraph.runs
        .map(
          (run, runIndex) =>
            `<span data-pr="${index}.${runIndex}" style="${escapeHtml(runCss(resolveRun(style, run)))}">${escapeHtml(run.text) || (!text && runIndex === 0 ? "\u200b" : "")}</span>`,
        )
        .join("");
      // An empty paragraph or a trailing line break needs a <br> to keep its line.
      const tail = !text || text.endsWith("\n") ? "<br>" : "";
      return `<p ${attributes}>${markerHtml}${runs}${tail}</p>`;
    })
    .join("");
}
