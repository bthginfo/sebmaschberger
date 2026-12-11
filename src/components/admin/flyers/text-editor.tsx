"use client";

// Editing a text box in place. Typing and deleting stay native (spell check, IME, mobile keyboards); line breaks,
// paragraphs, pasting and formatting go through the rich text model, so the DOM always matches what the PDF draws.

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";
import {
  applyRunStyle,
  comparePositions,
  deleteRange,
  insertText,
  orderRange,
  splitParagraph,
  type RunPatch,
  type TextPosition,
} from "@/lib/flyers/rich-text";
import type { Paragraph, TextElement } from "@/lib/flyers/schema";
import { textHtml, textRootCss } from "@/lib/flyers/text-html";
import { EDITOR_PX_PER_MM as S } from "@/lib/flyers/units";
import { rangeFor, readParagraphs, readSelection, writeSelection } from "./text-dom";
import { useFlyerText } from "./i18n";
import styles from "./flyers.module.css";

export interface TextSelectionState {
  id: string;
  anchor: TextPosition;
  focus: TextPosition;
}
export type FormatCommand = "bold" | "italic" | "underline";

export interface TextEditorProps {
  element: TextElement;
  /** Where the click that opened the editor happened (client coordinates), or "all" to select everything. */
  initial: { x: number; y: number } | "all" | "end";
  selection: TextSelectionState | null;
  /** Style for the next typed characters after formatting at a bare caret. */
  pending: RunPatch | null;
  onChange: (paragraphs: Paragraph[], kind: "typing" | "structure") => void;
  onSelection: (selection: TextSelectionState) => void;
  onPendingUsed: () => void;
  onHeight: (mm: number) => void;
  onFormat: (command: FormatCommand) => void;
  onExit: () => void;
  onUndo: () => void;
  onRedo: () => void;
}

export function TextEditor({
  element,
  initial,
  selection,
  pending,
  onChange,
  onSelection,
  onPendingUsed,
  onHeight,
  onFormat,
  onExit,
  onUndo,
  onRedo,
}: TextEditorProps) {
  const { t } = useFlyerText();
  const ref = useRef<HTMLDivElement>(null);
  /** The paragraphs the DOM currently shows. */
  const rendered = useRef<Paragraph[]>(element.paragraphs);
  const renderedStyle = useRef(element.style);
  const composing = useRef(false);
  const insertStart = useRef<TextPosition | null>(null);
  const latest = useRef({ element, selection, pending, onChange, onSelection, onPendingUsed, onHeight });
  latest.current = { element, selection, pending, onChange, onSelection, onPendingUsed, onHeight };

  const render = (paragraphs: Paragraph[], caret?: { anchor: TextPosition; focus: TextPosition }) => {
    const root = ref.current;
    if (!root) return;
    root.innerHTML = textHtml({ style: latest.current.element.style, paragraphs });
    rendered.current = paragraphs;
    renderedStyle.current = latest.current.element.style;
    if (caret && document.activeElement === root) writeSelection(root, caret.anchor, caret.focus);
    latest.current.onHeight(root.offsetHeight / S);
  };

  // First render, focus and caret.
  useLayoutEffect(() => {
    const root = ref.current!;
    root.innerHTML = textHtml(element);
    root.focus({ preventScroll: true });
    const selection = document.getSelection();
    if (initial === "all") {
      const range = document.createRange();
      range.selectNodeContents(root);
      selection?.removeAllRanges();
      selection?.addRange(range);
    } else if (initial === "end") {
      const last = element.paragraphs.length - 1;
      writeSelection(root, {
        p: last,
        o: element.paragraphs[last].runs.reduce((sum, run) => sum + run.text.length, 0),
      });
    } else {
      const point = (
        document as Document & {
          caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
        }
      ).caretPositionFromPoint?.(initial.x, initial.y);
      const range = point ? null : document.caretRangeFromPoint?.(initial.x, initial.y);
      if (point && root.contains(point.offsetNode)) selection?.collapse(point.offsetNode, point.offset);
      else if (range && root.contains(range.startContainer))
        selection?.collapse(range.startContainer, range.startOffset);
    }
    const state = readSelection(root);
    if (state) latest.current.onSelection({ id: element.id, ...state });
    return () => {
      CSS.highlights?.delete("flyer-selection");
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Changes from outside (inspector, undo): show them and keep the selection.
  useLayoutEffect(() => {
    if (element.paragraphs === rendered.current && element.style === renderedStyle.current) return;
    const current = latest.current.selection;
    render(element.paragraphs, current ? { anchor: current.anchor, focus: current.focus } : undefined);
  }, [element.paragraphs, element.style]); // eslint-disable-line react-hooks/exhaustive-deps

  // Keeps showing the selected text while the inspector has the focus.
  useEffect(() => {
    const root = ref.current;
    if (!root || !selection || typeof Highlight === "undefined" || !CSS.highlights) return;
    if (document.activeElement === root || !comparePositions(selection.anchor, selection.focus)) {
      CSS.highlights.delete("flyer-selection");
      return;
    }
    const [from, to] = orderRange(selection.anchor, selection.focus);
    const range = rangeFor(root, from, to);
    if (range) CSS.highlights.set("flyer-selection", new Highlight(range));
  });

  useEffect(() => {
    const handler = () => {
      const root = ref.current;
      if (!root || !root.contains(document.getSelection()?.anchorNode ?? null)) return;
      const state = readSelection(root);
      if (state) latest.current.onSelection({ id: latest.current.element.id, ...state });
    };
    document.addEventListener("selectionchange", handler);
    return () => document.removeEventListener("selectionchange", handler);
  }, []);

  function currentRange(): [TextPosition, TextPosition] | null {
    const root = ref.current;
    if (!root) return null;
    const state = readSelection(root);
    if (!state) return null;
    return orderRange(state.anchor, state.focus);
  }
  function replaceSelection(
    transform: (paragraphs: Paragraph[], at: TextPosition) => { paragraphs: Paragraph[]; caret: TextPosition },
  ) {
    const range = currentRange();
    if (!range) return;
    const { element } = latest.current;
    const removed = deleteRange(rendered.current, element.style, range[0], range[1]);
    const next = transform(removed.paragraphs, removed.caret);
    render(next.paragraphs, { anchor: next.caret, focus: next.caret });
    latest.current.onChange(next.paragraphs, "structure");
    latest.current.onSelection({ id: element.id, anchor: next.caret, focus: next.caret });
  }
  function insertPlain(text: string, softBreaks = false) {
    const { element, pending } = latest.current;
    replaceSelection((paragraphs, at) => {
      const result = insertText(paragraphs, element.style, at, text, undefined, softBreaks);
      if (pending && result.caret.p === at.p) {
        latest.current.onPendingUsed();
        return {
          paragraphs: applyRunStyle(result.paragraphs, element.style, at, result.caret, pending),
          caret: result.caret,
        };
      }
      return result;
    });
  }

  function handleBeforeInput(event: InputEvent) {
    const { element } = latest.current;
    switch (event.inputType) {
      case "insertParagraph":
        event.preventDefault();
        replaceSelection((paragraphs, at) => splitParagraph(paragraphs, element.style, at));
        return;
      case "insertLineBreak":
        event.preventDefault();
        insertPlain("\n", true);
        return;
      case "insertFromPaste":
      case "insertFromDrop":
      case "insertFromYank": {
        event.preventDefault();
        const text = event.dataTransfer?.getData("text/plain") ?? event.data ?? "";
        if (text) insertPlain(text);
        return;
      }
      case "formatBold":
        event.preventDefault();
        onFormat("bold");
        return;
      case "formatItalic":
        event.preventDefault();
        onFormat("italic");
        return;
      case "formatUnderline":
        event.preventDefault();
        onFormat("underline");
        return;
      case "historyUndo":
        event.preventDefault();
        onUndo();
        return;
      case "historyRedo":
        event.preventDefault();
        onRedo();
        return;
      default:
        if (event.inputType.startsWith("format")) {
          event.preventDefault();
          return;
        }
        if (event.inputType === "insertText" && latest.current.pending)
          insertStart.current = currentRange()?.[0] ?? null;
    }
  }
  useEffect(() => {
    const root = ref.current!;
    const listener = (event: Event) => handleBeforeInput(event as InputEvent);
    root.addEventListener("beforeinput", listener);
    return () => root.removeEventListener("beforeinput", listener);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  function handleInput() {
    const root = ref.current;
    if (!root || composing.current) return;
    const { element, pending } = latest.current;
    let { paragraphs, foreign } = readParagraphs(root, rendered.current, element.style);
    let state = readSelection(root);
    if (pending && insertStart.current && state) {
      paragraphs = applyRunStyle(paragraphs, element.style, insertStart.current, state.focus, pending);
      foreign = true;
      latest.current.onPendingUsed();
    }
    insertStart.current = null;
    if (foreign) render(paragraphs, state ?? undefined);
    else {
      rendered.current = paragraphs;
      latest.current.onHeight(root.offsetHeight / S);
    }
    if (!state) state = readSelection(root);
    latest.current.onChange(paragraphs, "typing");
    if (state) latest.current.onSelection({ id: element.id, ...state });
  }

  return (
    <div
      ref={ref}
      className={styles.text}
      contentEditable
      suppressContentEditableWarning
      spellCheck
      lang="de"
      role="textbox"
      aria-multiline="true"
      aria-label={t("Text bearbeiten")}
      style={textRootCss(element.style) as CSSProperties}
      onInput={handleInput}
      onCompositionStart={() => {
        composing.current = true;
      }}
      onCompositionEnd={() => {
        composing.current = false;
        handleInput();
      }}
      onPaste={event => {
        event.preventDefault();
        const text = event.clipboardData.getData("text/plain");
        if (text) insertPlain(text);
      }}
      onDrop={event => {
        event.preventDefault();
        const text = event.dataTransfer.getData("text/plain");
        if (text) insertPlain(text);
      }}
      onKeyDown={event => {
        const mod = event.metaKey || event.ctrlKey;
        if (event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          onExit();
          return;
        }
        if (mod && ["b", "i", "u"].includes(event.key.toLowerCase())) {
          event.preventDefault();
          event.stopPropagation();
          onFormat(event.key.toLowerCase() === "b" ? "bold" : event.key.toLowerCase() === "i" ? "italic" : "underline");
          return;
        }
        if (mod && event.key.toLowerCase() === "z") {
          event.preventDefault();
          event.stopPropagation();
          if (event.shiftKey) onRedo();
          else onUndo();
          return;
        }
        if (mod && event.key.toLowerCase() === "y") {
          event.preventDefault();
          event.stopPropagation();
          onRedo();
          return;
        }
        if (mod && ["d", "a", "c", "x", "v"].includes(event.key.toLowerCase())) event.stopPropagation();
        if (!mod && (event.key.startsWith("Arrow") || event.key === "Backspace" || event.key === "Delete"))
          event.stopPropagation();
      }}
      onPointerDown={event => event.stopPropagation()}
    />
  );
}
