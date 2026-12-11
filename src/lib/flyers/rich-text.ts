// Rich text of a text box: paragraphs of runs. A run stores only what differs from the box's base style, so changing
// the base style changes every run that does not override it. Pure functions, shared by editor and tests.

import { resolveFace, type FlyerFontId } from "./fonts";
import type { Paragraph, TextElement, TextRun, TextStyle } from "./schema";

export const RUN_KEYS = ["font", "weight", "italic", "underline", "size", "color", "tracking"] as const;
export type RunKey = (typeof RUN_KEYS)[number];
export type RunStyle = Pick<TextStyle, RunKey>;
export type RunPatch = Partial<RunStyle>;
export interface TextPosition {
  p: number;
  o: number;
}

export const paragraphText = (paragraph: Paragraph) => paragraph.runs.map(run => run.text).join("");
export const plainText = (paragraphs: Paragraph[]) => paragraphs.map(paragraphText).join("\n");

/** The full style of a run: base style plus the run's own values, with the font face that will be drawn. */
export function resolveRun(base: TextStyle, run: TextRun): RunStyle {
  const font = (run.font ?? base.font) as FlyerFontId;
  const face = resolveFace(font, run.weight ?? base.weight, run.italic ?? base.italic);
  return {
    font,
    weight: face.weight,
    italic: face.italic,
    underline: run.underline ?? base.underline,
    size: run.size ?? base.size,
    color: run.color ?? base.color,
    tracking: run.tracking ?? base.tracking,
  };
}

const overrides = (run: TextRun): Omit<TextRun, "text"> => {
  const { text: _text, ...rest } = run;
  return rest;
};
const sameOverrides = (a: TextRun, b: TextRun) => RUN_KEYS.every(key => a[key] === b[key]);

/** Removes overrides equal to the base style, merges neighbouring runs with the same style, keeps one run. */
export function normalizeParagraph(paragraph: Paragraph, base: TextStyle): Paragraph {
  const cleaned = paragraph.runs.map(run => {
    const next: TextRun = { text: run.text };
    for (const key of RUN_KEYS)
      if (run[key] !== undefined && run[key] !== base[key]) (next as Record<string, unknown>)[key] = run[key];
    return next;
  });
  const merged: TextRun[] = [];
  for (const run of cleaned) {
    const last = merged.at(-1);
    if (last && sameOverrides(last, run)) last.text += run.text;
    else if (run.text || !merged.length) merged.push({ ...run });
    else if (last && !last.text) merged[merged.length - 1] = { ...run };
  }
  // An empty first run followed by text carries no information.
  const runs = merged.length > 1 && !merged[0].text ? merged.slice(1) : merged;
  const result: Paragraph = { runs };
  if (paragraph.align && paragraph.align !== base.align) result.align = paragraph.align;
  if (paragraph.list) result.list = paragraph.list;
  return result;
}
export function normalizeParagraphs(paragraphs: Paragraph[], base: TextStyle): Paragraph[] {
  return (paragraphs.length ? paragraphs : [{ runs: [{ text: "" }] }]).map(paragraph =>
    normalizeParagraph(paragraph, base),
  );
}

/** Splits the runs of a paragraph so that `offset` falls on a run boundary; returns the index of the run starting there. */
function splitAt(runs: TextRun[], offset: number): number {
  let position = 0;
  for (let index = 0; index < runs.length; index++) {
    const run = runs[index];
    const end = position + run.text.length;
    if (offset === position) return index;
    if (offset < end) {
      runs.splice(
        index,
        1,
        { ...run, text: run.text.slice(0, offset - position) },
        { ...run, text: run.text.slice(offset - position) },
      );
      return index + 1;
    }
    position = end;
  }
  return runs.length;
}

export const comparePositions = (a: TextPosition, b: TextPosition) => a.p - b.p || a.o - b.o;
export const orderRange = (a: TextPosition, b: TextPosition): [TextPosition, TextPosition] =>
  comparePositions(a, b) <= 0 ? [a, b] : [b, a];
export const clampPosition = (paragraphs: Paragraph[], position: TextPosition): TextPosition => {
  const p = Math.max(0, Math.min(paragraphs.length - 1, position.p));
  return { p, o: Math.max(0, Math.min(paragraphText(paragraphs[p]).length, position.o)) };
};

/** Applies style values to the text between two positions. */
export function applyRunStyle(
  paragraphs: Paragraph[],
  base: TextStyle,
  from: TextPosition,
  to: TextPosition,
  patch: RunPatch,
): Paragraph[] {
  const [start, end] = orderRange(from, to);
  return normalizeParagraphs(
    paragraphs.map((paragraph, index) => {
      if (index < start.p || index > end.p) return paragraph;
      const runs = paragraph.runs.map(run => ({ ...run }));
      const length = paragraphText(paragraph).length;
      const first = splitAt(runs, index === start.p ? start.o : 0);
      const last = splitAt(runs, index === end.p ? end.o : length);
      for (let run = first; run < last; run++) Object.assign(runs[run], patch);
      return { ...paragraph, runs };
    }),
    base,
  );
}

/** The run style at a position: the run before the caret, or the first run at the start of a paragraph. */
export function styleAt(paragraphs: Paragraph[], position: TextPosition): Omit<TextRun, "text"> {
  const paragraph = paragraphs[clampPosition(paragraphs, position).p];
  let offset = 0;
  for (const run of paragraph.runs) {
    offset += run.text.length;
    if (position.o <= offset && (run.text.length || paragraph.runs.length === 1)) return overrides(run);
  }
  return overrides(paragraph.runs.at(-1)!);
}

/** Resolved styles of every run touched by a range (or at a caret), for the inspector. */
export function stylesInRange(
  paragraphs: Paragraph[],
  base: TextStyle,
  from: TextPosition,
  to: TextPosition,
): RunStyle[] {
  const [start, end] = orderRange(from, to);
  if (!comparePositions(start, end)) return [resolveRun(base, { text: "", ...styleAt(paragraphs, start) })];
  const result: RunStyle[] = [];
  paragraphs.forEach((paragraph, index) => {
    if (index < start.p || index > end.p) return;
    let offset = 0;
    for (const run of paragraph.runs) {
      const runStart = offset;
      const runEnd = offset + run.text.length;
      offset = runEnd;
      const selStart = index === start.p ? start.o : 0;
      const selEnd = index === end.p ? end.o : Infinity;
      if (runEnd > selStart && runStart < selEnd) result.push(resolveRun(base, run));
    }
  });
  return result.length ? result : [resolveRun(base, { text: "", ...styleAt(paragraphs, start) })];
}

/** Deletes the text between two positions; returns the paragraphs and the caret. */
export function deleteRange(
  paragraphs: Paragraph[],
  base: TextStyle,
  from: TextPosition,
  to: TextPosition,
): { paragraphs: Paragraph[]; caret: TextPosition } {
  const [start, end] = orderRange(from, to);
  if (!comparePositions(start, end)) return { paragraphs, caret: start };
  const head = paragraphs[start.p];
  const tail = paragraphs[end.p];
  const headRuns = head.runs.map(run => ({ ...run }));
  const tailRuns = tail.runs.map(run => ({ ...run }));
  const keepHead = headRuns.slice(0, splitAt(headRuns, start.o));
  const keepTail = tailRuns.slice(splitAt(tailRuns, end.o));
  const style = styleAt(paragraphs, { p: start.p, o: start.o });
  const merged: Paragraph = {
    ...head,
    runs: [...keepHead, ...keepTail].length ? [...keepHead, ...keepTail] : [{ text: "", ...style }],
  };
  return {
    paragraphs: normalizeParagraphs([...paragraphs.slice(0, start.p), merged, ...paragraphs.slice(end.p + 1)], base),
    caret: start,
  };
}

/** Inserts plain text at a position. Line breaks start new paragraphs with the same paragraph settings. */
export function insertText(
  paragraphs: Paragraph[],
  base: TextStyle,
  at: TextPosition,
  text: string,
  style = styleAt(paragraphs, at),
  softBreaks = false,
): { paragraphs: Paragraph[]; caret: TextPosition } {
  const normalized = text.replace(/\r\n?/g, "\n").replace(/\t/g, " ");
  const lines = softBreaks ? [normalized] : normalized.split("\n");
  const target = paragraphs[at.p];
  const runs = target.runs.map(run => ({ ...run }));
  const index = splitAt(runs, at.o);
  const before = runs.slice(0, index);
  const after = runs.slice(index);
  if (lines.length === 1) {
    const next = { ...target, runs: [...before, { text: lines[0], ...style }, ...after] };
    return {
      paragraphs: normalizeParagraphs([...paragraphs.slice(0, at.p), next, ...paragraphs.slice(at.p + 1)], base),
      caret: { p: at.p, o: at.o + lines[0].length },
    };
  }
  const { runs: _runs, ...settings } = target;
  const created: Paragraph[] = lines.map((line, lineIndex) => ({
    ...settings,
    runs: [
      ...(lineIndex === 0 ? before : []),
      { text: line, ...style },
      ...(lineIndex === lines.length - 1 ? after : []),
    ],
  }));
  return {
    paragraphs: normalizeParagraphs([...paragraphs.slice(0, at.p), ...created, ...paragraphs.slice(at.p + 1)], base),
    caret: { p: at.p + lines.length - 1, o: lines.at(-1)!.length },
  };
}

/** Splits a paragraph at the caret (Enter). The new paragraph keeps alignment, list and the style at the caret. */
export function splitParagraph(
  paragraphs: Paragraph[],
  base: TextStyle,
  at: TextPosition,
): { paragraphs: Paragraph[]; caret: TextPosition } {
  const target = paragraphs[at.p];
  const runs = target.runs.map(run => ({ ...run }));
  const index = splitAt(runs, at.o);
  const style = styleAt(paragraphs, at);
  const { runs: _runs, ...settings } = target;
  const first: Paragraph = {
    ...settings,
    runs: runs.slice(0, index).length ? runs.slice(0, index) : [{ text: "", ...style }],
  };
  const second: Paragraph = {
    ...settings,
    runs: runs.slice(index).length ? runs.slice(index) : [{ text: "", ...style }],
  };
  return {
    paragraphs: normalizeParagraphs([...paragraphs.slice(0, at.p), first, second, ...paragraphs.slice(at.p + 1)], base),
    caret: { p: at.p + 1, o: 0 },
  };
}

/** Sets paragraph settings for the paragraphs between two indexes. */
export function applyParagraphSettings(
  paragraphs: Paragraph[],
  base: TextStyle,
  first: number,
  last: number,
  patch: Partial<Pick<Paragraph, "align" | "list">>,
): Paragraph[] {
  return normalizeParagraphs(
    paragraphs.map((paragraph, index) => {
      if (index < Math.min(first, last) || index > Math.max(first, last)) return paragraph;
      const next = { ...paragraph, ...patch };
      if (patch.list === undefined && "list" in patch) delete next.list;
      return next;
    }),
    base,
  );
}

/** Changes the base style of a whole text box; runs lose their own value for the changed properties. */
export function setBaseStyle(element: TextElement, patch: Partial<TextStyle>): TextElement {
  const style = { ...element.style, ...patch };
  const runKeys = RUN_KEYS.filter(key => key in patch);
  const paragraphs = element.paragraphs.map(paragraph => ({
    ...paragraph,
    ...("align" in patch ? { align: undefined } : {}),
    runs: paragraph.runs.map(run => {
      const next = { ...run };
      for (const key of runKeys) delete next[key];
      return next;
    }),
  }));
  return { ...element, style, paragraphs: normalizeParagraphs(paragraphs, style) };
}

/** Scales every type size of a text box (used when a text box is resized at a corner). */
export function scaleTextSizes(element: TextElement, factor: number): TextElement {
  const clampSize = (value: number) => Math.round(Math.max(4, Math.min(400, value * factor)) * 10) / 10;
  return {
    ...element,
    style: {
      ...element.style,
      size: clampSize(element.style.size),
      spaceAfter: Math.min(144, Math.round(element.style.spaceAfter * factor * 10) / 10),
    },
    paragraphs: element.paragraphs.map(paragraph => ({
      ...paragraph,
      runs: paragraph.runs.map(run => (run.size ? { ...run, size: clampSize(run.size) } : run)),
    })),
  };
}

/** Paragraph numbers for numbered lists: consecutive numbered paragraphs count up, anything else restarts. */
export function listNumbers(paragraphs: Paragraph[]): (number | undefined)[] {
  let count = 0;
  return paragraphs.map(paragraph => {
    if (paragraph.list === "number") return ++count;
    count = 0;
    return undefined;
  });
}

/** Simple paragraphs from plain text, one per line, all in the base style. */
export function paragraphsFromText(
  text: string,
  settings: Partial<Pick<Paragraph, "align" | "list">> = {},
): Paragraph[] {
  return text.split("\n").map(line => ({ ...settings, runs: [{ text: line }] }));
}
