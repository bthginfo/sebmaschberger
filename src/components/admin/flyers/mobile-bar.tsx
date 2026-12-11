"use client";

// Touch editing on phones and tablets, in the manner of a layout app: a tool dock to insert (phone), a context bar
// with the most used actions for the selection, and small panels ("trays") that open above the bar. The full
// properties stay one tap away under "Mehr". The desktop keeps its toolbar and inspector column.

import { useEffect, useId, useState, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from "react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  ArrowDownToLine,
  Blend,
  Bold,
  CaseSensitive,
  Check,
  Copy,
  Crop,
  Expand,
  Files,
  Group,
  Image as ImageIcon,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Lock,
  Minus,
  Move,
  MoveRight,
  PaintBucket,
  PencilLine,
  Plus,
  QrCode,
  Shapes,
  SlidersHorizontal,
  Smile,
  Sparkles,
  SquareRoundCorner,
  Trash2,
  Type,
  Underline,
  Unlock,
  X,
} from "lucide-react";
import { FLYER_FONTS, hasBold } from "@/lib/flyers/fonts";
import { canFillPage, loadedGraphicCatalog } from "@/lib/flyers/graphics";
import { isStrokeShape } from "@/lib/flyers/shapes";
import type { FlyerElement } from "@/lib/flyers/schema";
import { contextActions, keyboardLift, type ContextAction } from "@/lib/flyers/touch";
import type { TextInfo } from "./inspector";
import { useSheetDrag } from "./inspector";
import type { FormatCommand } from "./text-editor";
import { useFlyerText } from "./i18n";
import styles from "./flyers.module.css";

export type TrayId =
  | "shapes"
  | "icons"
  | "graphics"
  | "background"
  | "pages"
  | "font"
  | "color"
  | "fill"
  | "stroke"
  | "ends"
  | "radius"
  | "crop"
  | "qr"
  | "logo"
  | "icon"
  | "position"
  | "colors"
  | "style";
export const TRAY_ELEMENT_ID = "fs-tray";
export const PROPERTIES_ELEMENT_ID = "fs-properties";

/** A media query as state (false on the server and before the first effect). */
export function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(false);
  useEffect(() => {
    const list = window.matchMedia(query);
    const update = () => setMatches(list.matches);
    update();
    list.addEventListener("change", update);
    return () => list.removeEventListener("change", update);
  }, [query]);
  return matches;
}

/**
 * Keeps the bottom bar on top of the on-screen keyboard: `lift` is how far it moves up, `visible` the height of the
 * visible part of the page, which limits the sheets while the keyboard is open.
 */
export function useKeyboardLift(ref: RefObject<HTMLElement | null>): { lift: number; visible: number } {
  const [state, setState] = useState({ lift: 0, visible: 0 });
  useEffect(() => {
    const viewport = window.visualViewport;
    const update = () => {
      const node = ref.current;
      if (!node) return;
      const lift = keyboardLift(node.getBoundingClientRect().bottom, viewport ?? null);
      const visible = Math.round(viewport?.height ?? window.innerHeight);
      setState(current => (current.lift === lift && current.visible === visible ? current : { lift, visible }));
    };
    update();
    viewport?.addEventListener("resize", update);
    viewport?.addEventListener("scroll", update);
    window.addEventListener("resize", update);
    return () => {
      viewport?.removeEventListener("resize", update);
      viewport?.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [ref]);
  return state;
}

/**
 * Taps on bar buttons must not take the focus from the text being typed, so the keyboard stays open. Only the mouse
 * event is cancelled (the focus moves there); cancelling the pointer event would cost the click in Safari.
 */
function keepFocus(event: ReactMouseEvent) {
  if (!(event.target as HTMLElement).closest("input, select, textarea, [contenteditable='true']"))
    event.preventDefault();
}

interface BarButtonProps {
  icon: ReactNode;
  label: string;
  onClick: () => void;
  pressed?: boolean;
  expanded?: boolean;
  controls?: string;
  danger?: boolean;
  disabled?: boolean;
  title?: string;
}
function BarButton({
  icon,
  label,
  onClick,
  pressed,
  expanded,
  controls = TRAY_ELEMENT_ID,
  danger,
  disabled,
  title,
}: BarButtonProps) {
  const { t } = useFlyerText();
  return (
    <button
      type="button"
      className={styles.barButton}
      onClick={onClick}
      aria-pressed={pressed}
      aria-expanded={expanded}
      aria-controls={expanded ? controls : undefined}
      data-danger={danger || undefined}
      disabled={disabled}
      title={title ? t(title) : undefined}
    >
      <span className={styles.barIcon} aria-hidden="true">
        {icon}
      </span>
      <span className={styles.barLabel}>{t(label)}</span>
    </button>
  );
}

function Swatch({ color, ring = false }: { color: string | null | undefined; ring?: boolean }) {
  return (
    <span
      className={styles.barSwatch}
      data-none={!color || undefined}
      style={
        color
          ? ring
            ? { boxShadow: `inset 0 0 0 3px ${color}, inset 0 0 0 4px rgba(0, 0, 0, .14)` }
            : { background: color }
          : undefined
      }
    />
  );
}

export function LogoGlyph({ size = 18 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      aria-hidden="true"
    >
      <rect x="3" y="5" width="7" height="14" rx="1" />
      <rect x="14" y="5" width="7" height="14" rx="1" />
    </svg>
  );
}

export interface ToolDockProps {
  tray: TrayId | null;
  onTray: (id: TrayId) => void;
  onText: () => void;
  onImage: () => void;
  onQr: () => void;
  onLogo: () => void;
  pages: boolean;
}

/** Phone, nothing selected: everything that can be added to the page, plus background and pages. */
export function ToolDock({ tray, onTray, onText, onImage, onQr, onLogo, pages }: ToolDockProps) {
  const { t } = useFlyerText();
  return (
    <div className={styles.barScroll} role="toolbar" aria-label={t("Einfügen und Seite")}>
      <BarButton icon={<Type size={21} />} label="Text" onClick={onText} />
      <BarButton icon={<ImageIcon size={21} />} label="Bild" onClick={onImage} />
      <BarButton
        icon={<Shapes size={21} />}
        label="Formen"
        expanded={tray === "shapes"}
        onClick={() => onTray("shapes")}
      />
      <BarButton
        icon={<Sparkles size={21} />}
        label="Grafiken"
        expanded={tray === "graphics"}
        onClick={() => onTray("graphics")}
      />
      <BarButton
        icon={<Smile size={21} />}
        label="Symbol"
        expanded={tray === "icons"}
        onClick={() => onTray("icons")}
      />
      <BarButton icon={<QrCode size={21} />} label="QR-Code" onClick={onQr} />
      <BarButton icon={<LogoGlyph size={21} />} label="Logo" onClick={onLogo} />
      <BarButton
        icon={<PaintBucket size={21} />}
        label="Hintergrund"
        expanded={tray === "background"}
        onClick={() => onTray("background")}
      />
      <BarButton
        icon={<Files size={21} />}
        label={pages ? "Seiten" : "Ebenen"}
        expanded={tray === "pages"}
        onClick={() => onTray("pages")}
      />
    </div>
  );
}

export interface ContextBarProps {
  selected: FlyerElement[];
  editingText: boolean;
  text: TextInfo | null;
  tray: TrayId | null;
  cropping: boolean;
  inspectorOpen: boolean;
  onTray: (id: TrayId) => void;
  onEdit: () => void;
  onFormat: (command: FormatCommand) => void;
  onAlign: () => void;
  onList: () => void;
  onCrop: () => void;
  onReplace: () => void;
  onArrange: (action: "duplicate" | "lock" | "delete") => void;
  /** "Mehrere": further taps on the page add elements to the selection or take them out. */
  multiSelect: boolean;
  onMultiSelect: () => void;
  onMore: () => void;
  /** Graphics: "Seite füllen" and "In den Hintergrund". */
  onFillPage: () => void;
  onToBack: () => void;
}

const ALIGN_ICONS = { left: AlignLeft, center: AlignCenter, right: AlignRight, justify: AlignJustify } as const;
const ALIGN_LABELS = { left: "Linksbündig", center: "Zentriert", right: "Rechtsbündig", justify: "Blocksatz" } as const;
const LIST_LABELS = { none: "Keine Aufzählung", bullet: "Punkte", dash: "Striche", number: "Nummern" } as const;

/** A selection: the actions of its element type first, then arranging, locking, deleting and all properties. */
export function ContextBar(props: ContextBarProps) {
  const { t } = useFlyerText();
  const { selected, editingText, text, tray } = props;
  const first = selected[0];
  const actions = contextActions(selected, editingText, id => {
    const def = loadedGraphicCatalog()?.get(id);
    return Boolean(def && canFillPage(def));
  });
  const styles0 = text?.styles ?? [];
  const bold = styles0.length > 0 && styles0.every(style => style.weight >= 600);
  const italic = styles0.length > 0 && styles0.every(style => style.italic);
  const underline = styles0.length > 0 && styles0.every(style => style.underline);
  const family = styles0[0] ? FLYER_FONTS[styles0[0].font] : null;
  const locked = selected.every(element => element.locked);
  const align = text?.align ?? "left";
  const AlignIcon = ALIGN_ICONS[align];
  const list = text?.list ?? "none";
  const line = first?.type === "shape" && isStrokeShape(first.shape);
  const color =
    first?.type === "text"
      ? styles0[0]?.color
      : first?.type === "icon" || first?.type === "qr"
        ? first.color
        : first?.type === "shape"
          ? first.fill
          : first?.type === "graphic"
            ? first.colors[0]
            : null;
  const strokeColor = first?.type === "shape" ? first.stroke : null;
  const tray0 = (id: TrayId) => ({ expanded: tray === id, onClick: () => props.onTray(id) });

  const button = (action: ContextAction): ReactNode => {
    switch (action) {
      case "edit":
        return <BarButton key={action} icon={<PencilLine size={21} />} label="Bearbeiten" onClick={props.onEdit} />;
      case "font":
        return <BarButton key={action} icon={<CaseSensitive size={22} />} label="Schrift" {...tray0("font")} />;
      case "color":
        return <BarButton key={action} icon={<Swatch color={color} />} label="Farbe" {...tray0("color")} />;
      case "align":
        return (
          <BarButton
            key={action}
            icon={<AlignIcon size={21} />}
            label="Ausrichtung"
            title={t("{current}. Tippen für die nächste Ausrichtung", { current: t(ALIGN_LABELS[align]) })}
            onClick={props.onAlign}
          />
        );
      case "bold":
        return (
          <BarButton
            key={action}
            icon={<Bold size={21} />}
            label="Fett"
            pressed={bold}
            disabled={Boolean(styles0[0] && !hasBold(styles0[0].font) && !bold)}
            title={
              styles0[0] && !hasBold(styles0[0].font)
                ? t("{font} hat keinen fetten Schnitt", { font: FLYER_FONTS[styles0[0].font].label })
                : undefined
            }
            onClick={() => props.onFormat("bold")}
          />
        );
      case "italic":
        return (
          <BarButton
            key={action}
            icon={<Italic size={21} />}
            label="Kursiv"
            pressed={italic}
            disabled={Boolean(family && !family.italic && !italic)}
            title={family && !family.italic ? t("{font} hat keine Kursive", { font: family.label }) : undefined}
            onClick={() => props.onFormat("italic")}
          />
        );
      case "underline":
        return (
          <BarButton
            key={action}
            icon={<Underline size={21} />}
            label="Unterstrichen"
            pressed={underline}
            onClick={() => props.onFormat("underline")}
          />
        );
      case "list":
        return (
          <BarButton
            key={action}
            icon={
              list === "number" ? <ListOrdered size={21} /> : list === "dash" ? <Minus size={21} /> : <List size={21} />
            }
            label="Liste"
            pressed={list !== "none"}
            title={t("{current}. Tippen für die nächste Art", { current: t(LIST_LABELS[list]) })}
            onClick={props.onList}
          />
        );
      case "replace":
        return <BarButton key={action} icon={<ImagePlus size={21} />} label="Ersetzen" onClick={props.onReplace} />;
      case "crop":
        return (
          <BarButton
            key={action}
            icon={<Crop size={21} />}
            label="Ausschnitt"
            expanded={props.cropping}
            onClick={props.onCrop}
          />
        );
      case "radius":
        return <BarButton key={action} icon={<SquareRoundCorner size={21} />} label="Rundung" {...tray0("radius")} />;
      case "ends":
        return (
          <BarButton
            key={action}
            icon={<MoveRight size={22} />}
            label="Pfeilspitzen"
            title="Pfeilspitzen, Linienenden und Biegung"
            {...tray0("ends")}
          />
        );
      case "fill":
        return <BarButton key={action} icon={<Swatch color={color} />} label="Füllung" {...tray0("fill")} />;
      case "stroke":
        return (
          <BarButton
            key={action}
            icon={
              first?.type === "icon" ? <SlidersHorizontal size={21} /> : <Swatch color={strokeColor} ring={!line} />
            }
            label={line ? "Linie" : first?.type === "icon" ? "Strich" : "Kontur"}
            {...tray0("stroke")}
          />
        );
      case "icon":
        return <BarButton key={action} icon={<Smile size={21} />} label="Symbol" {...tray0("icon")} />;
      case "qr":
        return <BarButton key={action} icon={<QrCode size={21} />} label="Inhalt" {...tray0("qr")} />;
      case "logo":
        return <BarButton key={action} icon={<LogoGlyph size={21} />} label="Darstellung" {...tray0("logo")} />;
      case "colors":
        return <BarButton key={action} icon={<Swatch color={color} />} label="Farben" {...tray0("colors")} />;
      case "style":
        return (
          <BarButton
            key={action}
            icon={<Blend size={21} />}
            label="Stil"
            title="Deckkraft, Spiegeln und Strichstärke"
            {...tray0("style")}
          />
        );
      case "fillPage":
        return <BarButton key={action} icon={<Expand size={21} />} label="Seite füllen" onClick={props.onFillPage} />;
      case "toBack":
        return (
          <BarButton
            key={action}
            icon={<ArrowDownToLine size={21} />}
            label="Hintergrund"
            title="In den Hintergrund legen"
            onClick={props.onToBack}
          />
        );
      case "duplicate":
        return (
          <BarButton
            key={action}
            icon={<Copy size={20} />}
            label="Duplizieren"
            onClick={() => props.onArrange("duplicate")}
          />
        );
      case "position":
        return (
          <BarButton
            key={action}
            icon={<Move size={21} />}
            label="Position"
            title="Ausrichten, zentrieren, verteilen und Ebenen"
            {...tray0("position")}
          />
        );
      case "select":
        return (
          <BarButton
            key={action}
            icon={<Group size={21} />}
            label="Mehrere"
            title="Mehrere auswählen: weitere Elemente antippen"
            pressed={props.multiSelect}
            onClick={props.onMultiSelect}
          />
        );
      case "lock":
        return (
          <BarButton
            key={action}
            icon={locked ? <Unlock size={20} /> : <Lock size={20} />}
            label={locked ? "Entsperren" : "Sperren"}
            pressed={locked}
            onClick={() => props.onArrange("lock")}
          />
        );
      case "delete":
        return (
          <BarButton
            key={action}
            icon={<Trash2 size={20} />}
            label="Löschen"
            danger
            onClick={() => props.onArrange("delete")}
          />
        );
      case "more":
        return (
          <BarButton
            key={action}
            icon={<SlidersHorizontal size={21} />}
            label="Mehr"
            title="Alle Eigenschaften"
            expanded={props.inspectorOpen}
            controls={PROPERTIES_ELEMENT_ID}
            onClick={props.onMore}
          />
        );
    }
  };
  const label = editingText
    ? t("Text formatieren")
    : selected.length > 1
      ? t("{count} Elemente", { count: selected.length })
      : t("Ausgewähltes Element");
  return (
    <div
      className={styles.barScroll}
      role="toolbar"
      aria-label={label}
      onMouseDown={editingText ? keepFocus : undefined}
    >
      {actions.map(button)}
    </div>
  );
}

/** The end of the bar: "Fertig" leaves text editing or the crop, or clears the selection. */
export function DoneButton({ onClick, label = "Fertig" }: { onClick: () => void; label?: string }) {
  const { t } = useFlyerText();
  return (
    <button type="button" className={`${styles.barButton} ${styles.barDone}`} onClick={onClick} onMouseDown={keepFocus}>
      <span className={styles.barIcon} aria-hidden="true">
        <Check size={21} />
      </span>
      <span className={styles.barLabel}>{t(label)}</span>
    </button>
  );
}

/**
 * A panel above the bar with a grip to pull it down. Non-modal: the page stays visible and can be edited while it is
 * open. While a text is being typed, taps on its buttons keep the keyboard open.
 */
export function Tray({
  title,
  onClose,
  keepTextFocus = false,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  keepTextFocus?: boolean;
  wide?: boolean;
  children: ReactNode;
}) {
  const sheet = useSheetDrag(onClose);
  const heading = useId();
  const { t } = useFlyerText();
  return (
    <section
      ref={sheet.ref}
      id={TRAY_ELEMENT_ID}
      className={styles.tray}
      data-wide={wide || undefined}
      data-bottom-overlay
      aria-labelledby={heading}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.stopPropagation();
          onClose();
        }
      }}
      onMouseDown={keepTextFocus ? keepFocus : undefined}
    >
      <div className={styles.sheetGrip} {...sheet.grip} aria-hidden="true" />
      <div className={styles.trayHead}>
        <h2 id={heading}>{t(title)}</h2>
        <button
          type="button"
          className={`${styles.tool} ${styles.iconTool}`}
          aria-label={t("{title} schließen", { title: t(title) })}
          title={t("Schließen")}
          onClick={onClose}
        >
          <X size={18} />
        </button>
      </div>
      <div className={styles.trayBody}>{children}</div>
    </section>
  );
}

/** − value + for sizes: large targets for fingers, the value stays editable. */
export function Stepper({
  label,
  value,
  unit,
  onStep,
  children,
}: {
  label: string;
  value: string;
  unit?: string;
  onStep: (direction: 1 | -1) => void;
  children?: ReactNode;
}) {
  const { t } = useFlyerText();
  return (
    <div className={styles.stepper} role="group" aria-label={t(label)}>
      <button
        type="button"
        className={styles.stepButton}
        aria-label={t("{label} verkleinern", { label: t(label) })}
        onClick={() => onStep(-1)}
      >
        <Minus size={18} aria-hidden="true" />
      </button>
      {children ?? (
        <output className={styles.stepValue}>
          {value}
          {unit ? ` ${unit}` : ""}
        </output>
      )}
      <button
        type="button"
        className={styles.stepButton}
        aria-label={t("{label} vergrößern", { label: t(label) })}
        onClick={() => onStep(1)}
      >
        <Plus size={18} aria-hidden="true" />
      </button>
    </div>
  );
}
