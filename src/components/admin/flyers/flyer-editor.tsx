"use client";

// The Flyer Studio editor: toolbar, fold map and panels, the canvas and the context inspector. Loaded on demand when a
// flyer is opened. Every change is a document snapshot (undo/redo) and is saved automatically.
// Phones and tablets edit by touch: a tool dock (phone), a context bar for the selection with small panels above it,
// and the inspector as a bottom sheet (see mobile-bar.tsx).

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ChevronLeft,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Keyboard,
  LoaderCircle,
  Lock,
  Minus,
  Move,
  PanelRight,
  Plus,
  QrCode,
  Redo2,
  Shapes,
  Smile,
  Sparkles,
  Type,
  Undo2,
  Unlock,
  Download,
  X,
} from "lucide-react";
import { isDark, type SwatchColor } from "@/lib/flyers/brand";
import { formatInfo, panelsFor, sheetsFor } from "@/lib/flyers/formats";
import {
  alignElements,
  centerOnPage,
  distributeElements,
  type AlignMode,
  type AlignTarget,
} from "@/lib/flyers/geometry";
import {
  fillFrame,
  graphicLabel,
  graphicName,
  insertFrame,
  loadedGraphicCatalog,
  type GraphicDef,
  type GraphicPalette,
} from "@/lib/flyers/graphics";
import { flyerIcon } from "@/lib/flyers/icons";
import {
  applyParagraphSettings,
  applyRunStyle,
  comparePositions,
  orderRange,
  paragraphText,
  plainText,
  resolveRun,
  setBaseStyle,
  stylesInRange,
  type RunPatch,
} from "@/lib/flyers/rich-text";
import {
  defaultTextStyle,
  type FlyerDocument,
  type FlyerElement,
  type FlyerPanel,
  type FlyerProject,
  type GraphicElement,
  type Paragraph,
  type ShapeElement,
  type TextElement,
  type TextStyle,
  type Alignment,
  type ListKind,
} from "@/lib/flyers/schema";
import { isLineShape, isStrokeShape } from "@/lib/flyers/shapes";
import { nextAlignment, revealDelta, snapsToFit, stepFontSize } from "@/lib/flyers/touch";
import { SAFE_MARGIN_MM, roundMm } from "@/lib/flyers/units";
import { FLYER_FONTS, WEIGHT_LABELS, fontsInUse, type FlyerFontId } from "@/lib/flyers/fonts";
import type { MediaAsset } from "@/lib/types";
import { ApiError, Button, Modal, Notice, Toggle, api, errorMessage } from "../admin-ui";
import { Canvas, elementLabel, type ElementUpdates } from "./canvas";
import { PanelView } from "./element-view";
import { ExportDialog } from "./export-dialog";
import { ImagePicker, pickedFromAsset, uploadToMediaLibrary, type PickedImage } from "./image-picker";
import {
  BackgroundFields,
  IconChooser,
  Inspector,
  LineEndFields,
  LogoFields,
  QrFields,
  StrokeFields,
  type TextInfo,
} from "./inspector";
import { FontPicker } from "./font-picker";
import { ShapeChooser, brandShape, type ShapePreset } from "./shape-picker";
import { GraphicChooser } from "./graphic-picker";
import { GraphicColorFields, GraphicStyleFields } from "./graphic-fields";
import { useGraphicCatalog } from "./graphic-view";
import { ColorField, SelectField, SliderField } from "./controls";
import {
  ContextBar,
  DoneButton,
  LogoGlyph,
  Stepper,
  ToolDock,
  Tray,
  useKeyboardLift,
  useMedia,
  type TrayId,
} from "./mobile-bar";
import { ALIGN_OPTIONS, PositionControls } from "./position";
import { wordAt } from "./text-dom";
import type { FormatCommand, TextSelectionState } from "./text-editor";
import { useFlyerText, type FlyerText } from "./i18n";
import { useFlyerBrand } from "./brand-context";
import styles from "./flyers.module.css";
import graphicStyles from "./graphics.module.css";

type SaveState = "saved" | "saving" | "dirty" | "error" | "conflict";
type Dialog =
  null | { kind: "image"; target: "insert" | "replace" | "background" } | { kind: "export" } | { kind: "shortcuts" };
export interface EditorProps {
  id: string;
  media: MediaAsset[];
  onMediaUploaded: (asset: MediaAsset) => void;
  toast: (text: string, error?: boolean) => void;
  onClose: () => void;
}

const PHYSICAL = 96 / 25.4; // screen px per mm at 100 %
const PAD = 56;
const PHONE_PAD = 22;
const CLIPBOARD_TYPE = "application/x-flyer-studio-elements";
let memoryClipboard: { text: string; elements: FlyerElement[] } | null = null;
let keyboardCutAt = 0;
const newId = (type: string) => `${type}-${crypto.randomUUID().slice(0, 8)}`;
const isMac = () => typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

export default function FlyerEditor({ id, media, onMediaUploaded, toast, onClose }: EditorProps) {
  const { t, language } = useFlyerText();
  const { office, palette, swatches: extraSwatches, siteFonts } = useFlyerBrand();
  const untitled = t("Unbenannter Flyer");
  const [doc, setDoc] = useState<FlyerDocument | null>(null);
  const docRef = useRef<FlyerDocument | null>(null);
  const [name, setName] = useState("");
  const nameRef = useRef("");
  const revision = useRef(0);
  const saved = useRef("");
  const [save, setSave] = useState<SaveState>("saved");
  const [loadError, setLoadError] = useState("");
  const history = useRef<{ past: FlyerDocument[]; future: FlyerDocument[]; key: string; at: number }>({
    past: [],
    future: [],
    key: "",
    at: 0,
  });
  const [historyState, setHistoryState] = useState({ undo: false, redo: false });
  const [panelId, setPanelId] = useState("");
  const [selection, setSelection] = useState<string[]>([]);
  const [editing, setEditing] = useState<{ id: string; initial: { x: number; y: number } | "all" | "end" } | null>(
    null,
  );
  const [textSelection, setTextSelection] = useState<TextSelectionState | null>(null);
  const [pending, setPending] = useState<RunPatch | null>(null);
  const [cropId, setCropId] = useState<string | null>(null);
  const [zoomMode, setZoomMode] = useState<"fit" | number>("fit");
  const [fitZoom, setFitZoom] = useState(2);
  const [guides, setGuides] = useState(true);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [shapeMenu, setShapeMenu] = useState(false);
  const shapeMenuRef = useRef<HTMLDivElement>(null);
  const [graphicMenu, setGraphicMenu] = useState(false);
  const graphicMenuRef = useRef<HTMLDivElement>(null);
  /** "In den Hintergrund" also locks the graphic (the inspector's check box). */
  const [lockBackground, setLockBackground] = useState(true);
  /** Several elements: align them to each other or move them together on the page. Shared by all position controls. */
  const [alignTo, setAlignTo] = useState<AlignTarget>("selection");
  const [positionOpen, setPositionOpen] = useState(false);
  /** Touch bar "Mehrere": taps add to the selection until it is empty again or "Fertig". */
  const [multiSelect, setMultiSelect] = useState(false);
  const positionRef = useRef<HTMLDivElement>(null);
  const phone = useMedia("(max-width: 759px)");
  const compact = useMedia("(max-width: 1099px)");
  const coarse = useMedia("(pointer: coarse)");
  /** The open panel of the dock or context bar, tied to the selection it was opened for. */
  const [trayState, setTrayState] = useState<{ id: TrayId; for: string } | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const stageRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const keyboard = useKeyboardLift(editorRef);

  // ---- Loading and saving --------------------------------------------------------------------------------------
  useEffect(() => {
    let active = true;
    api<{ flyer: FlyerProject }>(`/api/admin/flyers/item?id=${encodeURIComponent(id)}`)
      .then(({ flyer }) => {
        if (!active) return;
        docRef.current = flyer.doc;
        setDoc(flyer.doc);
        setName(flyer.name);
        nameRef.current = flyer.name;
        revision.current = flyer.revision;
        saved.current = JSON.stringify({ name: flyer.name, doc: flyer.doc });
        setPanelId(flyer.doc.panels[0].id);
      })
      .catch(error => active && setLoadError(errorMessage(error, t)));
    return () => {
      active = false;
    };
  }, [id]);

  const saving = useRef<Promise<boolean> | null>(null);
  const saveNow = useCallback(
    async (force = false): Promise<boolean> => {
      if (saving.current) {
        await saving.current;
      }
      const current = docRef.current;
      if (!current) return true;
      const body = { name: nameRef.current.trim() || untitled, doc: current };
      const json = JSON.stringify(body);
      if (json === saved.current && !force) {
        setSave("saved");
        return true;
      }
      setSave("saving");
      const run = (async () => {
        try {
          const result = await api<{ revision: number }>("/api/admin/flyers/item", {
            method: "PUT",
            body: JSON.stringify({ id, revision: revision.current, ...body, ...(force ? { force: true } : {}) }),
          });
          revision.current = result.revision;
          saved.current = json;
          const now = JSON.stringify({ name: nameRef.current.trim() || untitled, doc: docRef.current });
          setSave(now === json ? "saved" : "dirty");
          return true;
        } catch (error) {
          setSave(error instanceof ApiError && error.status === 409 ? "conflict" : "error");
          if (!(error instanceof ApiError && error.status === 409)) toast(errorMessage(error, t), true);
          return false;
        }
      })();
      saving.current = run;
      try {
        return await run;
      } finally {
        saving.current = null;
      }
    },
    [id, toast, t, untitled],
  );

  const dirtyJson = doc ? JSON.stringify({ name: name.trim() || untitled, doc }) : "";
  useEffect(() => {
    if (!doc || save === "conflict") return;
    if (dirtyJson === saved.current) return;
    setSave(current => (current === "saving" ? current : "dirty"));
    const timer = setTimeout(() => {
      void saveNow();
    }, 1200);
    return () => clearTimeout(timer);
  }, [dirtyJson]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const handler = (event: BeforeUnloadEvent) => {
      if (
        docRef.current &&
        JSON.stringify({ name: nameRef.current.trim() || untitledRef.current, doc: docRef.current }) !== saved.current
      ) {
        event.preventDefault();
        event.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  // Leaving the area (navigation, sign-out) saves what the autosave timer has not sent yet.
  const saveRef = useRef(saveNow);
  saveRef.current = saveNow;
  const untitledRef = useRef(untitled);
  untitledRef.current = untitled;
  useEffect(
    () => () => {
      if (
        docRef.current &&
        JSON.stringify({ name: nameRef.current.trim() || untitledRef.current, doc: docRef.current }) !== saved.current
      )
        void saveRef.current();
    },
    [],
  );
  async function leave() {
    if (
      save !== "saved" &&
      !(await saveNow()) &&
      !window.confirm(t("Die letzten Änderungen konnten nicht gespeichert werden. Trotzdem schließen?"))
    )
      return;
    onClose();
  }
  async function reloadLatest() {
    const { flyer } = await api<{ flyer: FlyerProject }>(`/api/admin/flyers/item?id=${encodeURIComponent(id)}`);
    docRef.current = flyer.doc;
    setDoc(flyer.doc);
    setName(flyer.name);
    nameRef.current = flyer.name;
    revision.current = flyer.revision;
    saved.current = JSON.stringify({ name: flyer.name, doc: flyer.doc });
    history.current = { past: [], future: [], key: "", at: 0 };
    setHistoryState({ undo: false, redo: false });
    setSelection([]);
    setEditing(null);
    setSave("saved");
  }

  // ---- Document changes and history -------------------------------------------------------------------------------
  const commit = useCallback((next: FlyerDocument, key = "") => {
    const previous = docRef.current;
    if (!previous || previous === next) return;
    const h = history.current;
    const now = Date.now();
    if (!key || key !== h.key || now - h.at > 1500) {
      h.past.push(previous);
      if (h.past.length > 120) h.past.shift();
    }
    h.key = key;
    h.at = now;
    h.future = [];
    docRef.current = next;
    setDoc(next);
    setHistoryState({ undo: h.past.length > 0, redo: false });
  }, []);
  const silent = useCallback((next: FlyerDocument) => {
    docRef.current = next;
    setDoc(next);
  }, []);
  const undo = useCallback(() => {
    const h = history.current;
    const previous = h.past.pop();
    if (!previous || !docRef.current) return;
    h.future.push(docRef.current);
    h.key = "";
    docRef.current = previous;
    setDoc(previous);
    setHistoryState({ undo: h.past.length > 0, redo: true });
    setSelection(current =>
      current.filter(entry => previous.panels.some(panel => panel.elements.some(element => element.id === entry))),
    );
  }, []);
  const redo = useCallback(() => {
    const h = history.current;
    const next = h.future.pop();
    if (!next || !docRef.current) return;
    h.past.push(docRef.current);
    h.key = "";
    docRef.current = next;
    setDoc(next);
    setHistoryState({ undo: true, redo: h.future.length > 0 });
  }, []);

  const panel = doc?.panels.find(entry => entry.id === panelId) ?? doc?.panels[0];
  const usedFonts = useMemo(() => (doc ? fontsInUse(doc.panels) : []), [doc]);
  // A font file arrives after the text was laid out with it hidden (font-display: block): lay out again, so text boxes
  // take their real height.
  const [, setFontsLoaded] = useState(0);
  useEffect(() => {
    const fonts = typeof document !== "undefined" ? document.fonts : undefined;
    if (!fonts) return;
    const done = () => setFontsLoaded(count => count + 1);
    fonts.addEventListener("loadingdone", done);
    return () => fonts.removeEventListener("loadingdone", done);
  }, []);
  const specs = useMemo(() => (doc ? panelsFor(doc.type, doc.orientation) : []), [doc?.type, doc?.orientation]); // eslint-disable-line react-hooks/exhaustive-deps
  const spec = specs.find(entry => entry.id === panel?.id) ?? specs[0];

  const mapPanel = useCallback(
    (fn: (panel: FlyerPanel) => FlyerPanel, key = "", targetId?: string) => {
      const current = docRef.current;
      if (!current) return;
      const target = targetId ?? panelIdRef.current;
      commit({ ...current, panels: current.panels.map(entry => (entry.id === target ? fn(entry) : entry)) }, key);
    },
    [commit],
  );
  const panelIdRef = useRef(panelId);
  panelIdRef.current = panel?.id ?? panelId;
  const updateElements = useCallback(
    (updates: ElementUpdates, key = "") => {
      mapPanel(
        entry => ({
          ...entry,
          elements: entry.elements.map(element =>
            updates[element.id] ? ({ ...element, ...updates[element.id] } as FlyerElement) : element,
          ),
        }),
        key,
      );
    },
    [mapPanel],
  );

  // ---- Selection helpers --------------------------------------------------------------------------------------------
  const selected = useMemo(
    () => panel?.elements.filter(element => selection.includes(element.id)) ?? [],
    [panel, selection],
  );
  const single = selected.length === 1 ? selected[0] : null;
  const selectPanel = (next: string) => {
    setEditing(null);
    setCropId(null);
    setSelection([]);
    setPanelId(next);
    setTextSelection(null);
    const spec = specs.find(entry => entry.id === next);
    if (spec) setAnnouncement(t("{page} geöffnet", { page: t(spec.label) }));
  };
  useEffect(() => {
    if (single) setAnnouncement(t("{element} ausgewählt", { element: t(elementLabel(single, language)) }));
    else if (selected.length > 1) setAnnouncement(t("{count} Elemente ausgewählt", { count: selected.length }));
  }, [single?.id, selected.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Zoom ------------------------------------------------------------------------------------------------------------
  const pad = phone ? PHONE_PAD : PAD;
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !spec) return;
    const update = () => {
      const width = stage.clientWidth - pad * 2;
      const height = stage.clientHeight - pad * 2;
      setFitZoom(Math.max(0.4, Math.min(width / spec.width, height / spec.height)));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [spec?.width, spec?.height, doc !== null, pad]); // eslint-disable-line react-hooks/exhaustive-deps
  const zoom = zoomMode === "fit" ? fitZoom : zoomMode;
  const zoomLimits = useMemo(() => ({ min: Math.max(0.2, fitZoom * 0.5), max: 40 }), [fitZoom]);
  const onPinch = useCallback(
    (value: number, done: boolean) => setZoomMode(done && snapsToFit(value, fitZoom) ? "fit" : value),
    [fitZoom],
  );
  const zoomStep = useCallback(
    (direction: 1 | -1) => {
      setZoomMode(current => {
        const value = current === "fit" ? fitZoom : current;
        return Math.max(0.4, Math.min(40, Math.round(value * (direction > 0 ? 1.25 : 0.8) * 1000) / 1000));
      });
    },
    [fitZoom],
  );

  // ---- Inserting elements ----------------------------------------------------------------------------------------
  function insert(element: FlyerElement, edit = false) {
    mapPanel(entry => ({ ...entry, elements: [...entry.elements, element] }));
    setSelection([element.id]);
    setCropId(null);
    if (edit) setEditing({ id: element.id, initial: "all" });
    else setEditing(null);
    if (phone) setInspectorOpen(false);
  }
  function centered(w: number, h: number) {
    return { x: roundMm((spec.width - w) / 2), y: roundMm((spec.height - h) / 2) };
  }
  function addText() {
    const w = Math.min(spec.width - 2 * SAFE_MARGIN_MM - 10, 90);
    const element: TextElement = {
      id: newId("text"),
      type: "text",
      ...centered(w, 10),
      w,
      h: 10,
      rotation: 0,
      opacity: 1,
      style: newTextStyle(),
      paragraphs: [{ runs: [{ text: t("Ihr Text") }] }],
    };
    insert(element, true);
  }
  /** Inserts a shape from the "Form" popover or the "Formen" panel, in the middle of the page. */
  function addShape(preset: ShapePreset) {
    setShapeMenu(false);
    setTrayState(null);
    insert({
      id: newId("shape"),
      ...brandShape(preset.make({ w: spec.width, h: spec.height }), { line: palette.primary, fill: palette.tint }),
    } as ShapeElement);
    setAnnouncement(t("{shape} eingefügt", { shape: t(preset.label) }));
  }
  /** Inserts a graphic from the "Grafiken" popover or panel: edge graphics (waves) at their edge, others in the middle. */
  function addGraphic(def: GraphicDef, colorSet: GraphicPalette) {
    setGraphicMenu(false);
    setTrayState(null);
    const element: GraphicElement = {
      id: newId("graphic"),
      type: "graphic",
      graphic: def.id,
      ...insertFrame(def, spec),
      rotation: 0,
      opacity: 1,
      colors: def.slots.map(role => colorSet.colors[role]),
      ...(def.stroke !== undefined ? { strokeWidth: def.stroke } : {}),
    };
    insert(element);
    setAnnouncement(t("Grafik „{name}“ eingefügt", { name: graphicName(def, language) }));
  }
  /** "In den Hintergrund": the selection goes behind everything else, locked if the option is on. One undo step. */
  function toBackground() {
    if (!selection.length) return;
    mapPanel(entry => {
      const chosen = entry.elements
        .filter(element => selection.includes(element.id))
        .map(element => (lockBackground ? { ...element, locked: true } : element));
      return { ...entry, elements: [...chosen, ...entry.elements.filter(element => !selection.includes(element.id))] };
    });
    setAnnouncement(lockBackground ? t("In den Hintergrund gelegt und gesperrt") : t("In den Hintergrund gelegt"));
  }
  /** "Seite füllen": the graphic covers the page with its bleed, or runs along its edge (waves). */
  function fillPage() {
    if (single?.type !== "graphic" || single.locked) return;
    const def = loadedGraphicCatalog()?.get(single.graphic);
    if (!def) return;
    updateElements({ [single.id]: fillFrame(def, spec, single) });
    setAnnouncement(t("Grafik füllt die Seite"));
  }
  function addIcon(icon = "phone") {
    insert({
      id: newId("icon"),
      type: "icon",
      ...centered(14, 14),
      w: 14,
      h: 14,
      rotation: 0,
      opacity: 1,
      icon,
      color: palette.primary,
      strokeWidth: 2,
    });
    if (!phone) setInspectorOpen(true);
  }
  function newTextStyle(): TextStyle {
    return {
      ...defaultTextStyle,
      font: siteFonts[siteFonts.length - 1] ?? defaultTextStyle.font,
      color: panel && isDark(panel.background.color) ? "#ffffff" : palette.ink,
    };
  }
  function addQr() {
    insert({
      id: newId("qr"),
      type: "qr",
      ...centered(30, 30),
      w: 30,
      h: 30,
      rotation: 0,
      opacity: 1,
      qr: office.url
        ? { kind: "url", url: office.url }
        : office.phone
          ? { kind: "tel", number: office.phone }
          : { kind: "url", url: "" },
      color: palette.ink,
      background: "#ffffff",
    });
    if (!phone) setInspectorOpen(true);
  }
  async function addLogo() {
    const logo = office.logo;
    if (!logo) {
      toast(t("Für diese Website ist noch kein Logo hinterlegt. Laden Sie es unter Design → Logo hoch."), true);
      return;
    }
    const w = Math.min(60, spec.width - 2 * SAFE_MARGIN_MM);
    const h = roundMm((w * logo.height) / logo.width);
    insert({
      id: newId("logo"),
      type: "logo",
      ...centered(w, h),
      w,
      h,
      rotation: 0,
      opacity: 1,
      src: logo.src,
      natural: { w: logo.width, h: logo.height },
      variant: panel && isDark(panel.background.color) ? "white" : "original",
    });
  }
  function placeImage(image: PickedImage, target: "insert" | "replace" | "background") {
    setDialog(null);
    if (target === "background") {
      mapPanel(entry => ({
        ...entry,
        background: {
          ...entry.background,
          image: { src: image.src, natural: image.natural, crop: { zoom: 1, x: 0.5, y: 0.5 }, opacity: 1 },
        },
      }));
      return;
    }
    if (target === "replace" && single?.type === "image") {
      updateElements({ [single.id]: { src: image.src, natural: image.natural, crop: { zoom: 1, x: 0.5, y: 0.5 } } });
      return;
    }
    const w = Math.min(spec.width - 2 * SAFE_MARGIN_MM, spec.width * 0.7);
    const h = roundMm(Math.min(spec.height * 0.6, (w * image.natural.h) / image.natural.w));
    insert({
      id: newId("image"),
      type: "image",
      ...centered(w, h),
      w: roundMm(w),
      h,
      rotation: 0,
      opacity: 1,
      src: image.src,
      natural: image.natural,
      crop: { zoom: 1, x: 0.5, y: 0.5 },
      radius: 0,
      alt: image.name.slice(0, 300),
    });
  }

  // ---- Arranging --------------------------------------------------------------------------------------------------
  function arrange(action: "forward" | "backward" | "front" | "back" | "duplicate" | "delete" | "lock" | "hide") {
    if (!panel || !selection.length) return;
    if (action === "delete") {
      mapPanel(entry => ({ ...entry, elements: entry.elements.filter(element => !selection.includes(element.id)) }));
      setSelection([]);
      setEditing(null);
      setCropId(null);
      setAnnouncement(t("Gelöscht"));
      return;
    }
    if (action === "duplicate") {
      const copies = selected.map(element => ({
        ...structuredClone(element),
        id: newId(element.type),
        x: roundMm(element.x + 5),
        y: roundMm(element.y + 5),
        locked: undefined,
      }));
      mapPanel(entry => ({ ...entry, elements: [...entry.elements, ...copies] }));
      setSelection(copies.map(copy => copy.id));
      return;
    }
    if (action === "lock") {
      const lock = !selected.every(element => element.locked);
      updateElements(Object.fromEntries(selected.map(element => [element.id, { locked: lock || undefined }])));
      return;
    }
    if (action === "hide") {
      const hide = !selected.every(element => element.hidden);
      updateElements(Object.fromEntries(selected.map(element => [element.id, { hidden: hide || undefined }])));
      if (hide) setSelection([]);
      return;
    }
    mapPanel(entry => {
      const list = [...entry.elements];
      const chosen = list.filter(element => selection.includes(element.id));
      const rest = list.filter(element => !selection.includes(element.id));
      if (action === "front") return { ...entry, elements: [...rest, ...chosen] };
      if (action === "back") return { ...entry, elements: [...chosen, ...rest] };
      const step = action === "forward" ? 1 : -1;
      const order = step > 0 ? [...list.keys()].reverse() : [...list.keys()];
      for (const index of order) {
        if (!selection.includes(list[index].id)) continue;
        const target = index + step;
        if (target < 0 || target >= list.length || selection.includes(list[target].id)) continue;
        [list[index], list[target]] = [list[target], list[index]];
      }
      return { ...entry, elements: list };
    });
  }
  // Aligning, centring and distributing: one undo step per click, nothing (and no step) when nothing moves.
  function place(updates: ElementUpdates, message: string) {
    if (!Object.keys(updates).length) {
      setAnnouncement(t("{action}: keine Änderung", { action: message }));
      return;
    }
    updateElements(updates);
    setAnnouncement(message);
  }
  function align(mode: AlignMode) {
    if (!spec) return;
    const target: AlignTarget = selected.length > 1 ? alignTo : "page";
    const option = ALIGN_OPTIONS.find(entry => entry.mode === mode)!;
    place(
      alignElements(selected, mode, { w: spec.width, h: spec.height }, target),
      target === "page"
        ? t("{label} ausgerichtet (an der Seite)", { label: t(option.label) })
        : t("{label} ausgerichtet (aneinander)", { label: t(option.label) }),
    );
  }
  function centerPage() {
    if (spec) place(centerOnPage(selected, { w: spec.width, h: spec.height }), t("Auf der Seite zentriert"));
  }
  function distribute(axis: "horizontal" | "vertical") {
    place(
      distributeElements(selected, axis),
      axis === "horizontal" ? t("Waagerecht verteilt") : t("Senkrecht verteilt"),
    );
  }
  function nudge(dx: number, dy: number) {
    const movable = selected.filter(element => !element.locked);
    if (!movable.length) return;
    updateElements(
      Object.fromEntries(
        movable.map(element => [element.id, { x: roundMm(element.x + dx), y: roundMm(element.y + dy) }]),
      ),
      "nudge",
    );
  }

  // ---- Text formatting ---------------------------------------------------------------------------------------------
  const textElement = (editing ? panel?.elements.find(element => element.id === editing.id) : single) as
    TextElement | undefined;
  const activeText = textElement?.type === "text" ? textElement : undefined;
  const textRange =
    editing && activeText && textSelection?.id === activeText.id
      ? orderRange(textSelection.anchor, textSelection.focus)
      : null;
  const textInfo: TextInfo | null = useMemo(() => {
    if (!activeText) return null;
    const base = activeText.style;
    if (textRange) {
      const collapsed = !comparePositions(textRange[0], textRange[1]);
      const styles = stylesInRange(activeText.paragraphs, base, textRange[0], textRange[1]).map(style =>
        pending && collapsed ? { ...style, ...pending } : style,
      );
      const paragraph = activeText.paragraphs[Math.min(textRange[0].p, activeText.paragraphs.length - 1)];
      return {
        styles,
        base,
        align: paragraph?.align ?? base.align,
        list: paragraph?.list ?? "none",
        scope: collapsed ? "caret" : "selection",
      };
    }
    const styles = activeText.paragraphs.flatMap(paragraph => paragraph.runs.map(run => resolveRun(base, run)));
    const aligns = [...new Set(activeText.paragraphs.map(paragraph => paragraph.align ?? base.align))];
    const lists = [...new Set(activeText.paragraphs.map(paragraph => paragraph.list ?? "none"))];
    return {
      styles,
      base,
      align: aligns.length === 1 ? aligns[0] : undefined,
      list: lists.length === 1 ? (lists[0] as ListKind | "none") : undefined,
      scope: "box",
    };
  }, [activeText, textRange?.[0].p, textRange?.[0].o, textRange?.[1].p, textRange?.[1].o, pending]); // eslint-disable-line react-hooks/exhaustive-deps

  function setText(element: TextElement, next: Partial<TextElement>, key = "") {
    updateElements({ [element.id]: next }, key);
  }
  function applyTextStyle(patch: RunPatch) {
    if (!activeText) {
      const texts = selected.filter((element): element is TextElement => element.type === "text");
      if (texts.length)
        updateElements(
          Object.fromEntries(texts.map(element => [element.id, setBaseStyle(element, patch as Partial<TextStyle>)])),
        );
      return;
    }
    if (textRange) {
      const [from, to] = textRange;
      if (comparePositions(from, to)) {
        setText(activeText, { paragraphs: applyRunStyle(activeText.paragraphs, activeText.style, from, to, patch) });
        return;
      }
      const word = wordAt(paragraphText(activeText.paragraphs[from.p]), from.o);
      if (word) {
        setText(activeText, {
          paragraphs: applyRunStyle(
            activeText.paragraphs,
            activeText.style,
            { p: from.p, o: word[0] },
            { p: from.p, o: word[1] },
            patch,
          ),
        });
        return;
      }
      setPending(current => ({ ...current, ...patch }));
      return;
    }
    const texts = selected.filter((element): element is TextElement => element.type === "text");
    updateElements(
      Object.fromEntries(texts.map(element => [element.id, setBaseStyle(element, patch as Partial<TextStyle>)])),
    );
  }
  function applyParagraph(patch: { align?: Alignment; list?: ListKind | null }) {
    const targets = activeText
      ? [activeText]
      : selected.filter((element): element is TextElement => element.type === "text");
    const updates: ElementUpdates = {};
    for (const element of targets) {
      if (textRange && element === activeText) {
        const settings = "list" in patch ? { list: patch.list ?? undefined } : { align: patch.align };
        updates[element.id] = {
          paragraphs: applyParagraphSettings(
            element.paragraphs,
            element.style,
            textRange[0].p,
            textRange[1].p,
            settings,
          ),
        };
      } else if (patch.align) updates[element.id] = setBaseStyle(element, { align: patch.align });
      else
        updates[element.id] = {
          paragraphs: applyParagraphSettings(element.paragraphs, element.style, 0, element.paragraphs.length - 1, {
            list: patch.list ?? undefined,
          }),
        };
    }
    updateElements(updates);
  }
  function applyTextBox(patch: Partial<Pick<TextStyle, "lineHeight" | "spaceAfter">>) {
    const targets = activeText
      ? [activeText]
      : selected.filter((element): element is TextElement => element.type === "text");
    updateElements(Object.fromEntries(targets.map(element => [element.id, { style: { ...element.style, ...patch } }])));
  }
  function format(command: FormatCommand) {
    const info = textInfo;
    if (!info) return;
    if (command === "bold") applyTextStyle({ weight: info.styles.every(style => style.weight >= 600) ? 400 : 700 });
    if (command === "italic") applyTextStyle({ italic: !info.styles.every(style => style.italic) });
    if (command === "underline") applyTextStyle({ underline: !info.styles.every(style => style.underline) });
  }

  // ---- Clipboard ----------------------------------------------------------------------------------------------------
  const pasteElements = useCallback(
    (elements: FlyerElement[]) => {
      const copies = elements.map(element => ({
        ...structuredClone(element),
        id: newId(element.type),
        x: roundMm(element.x + 4),
        y: roundMm(element.y + 4),
        locked: undefined,
        hidden: undefined,
      }));
      mapPanel(entry => ({ ...entry, elements: [...entry.elements, ...copies] }));
      setSelection(copies.map(copy => copy.id));
    },
    [mapPanel],
  );

  const positionShown = positionOpen && selected.length > 0 && !compact;
  const stateRef = useRef({ selected, editing, cropId, dialog, single, phone, panel, positionShown });
  stateRef.current = { selected, editing, cropId, dialog, single, phone, panel, positionShown };
  useEffect(() => {
    const typing = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName));
    const copy = (event: ClipboardEvent, cut: boolean) => {
      const state = stateRef.current;
      if (typing(event.target) || state.dialog || !state.selected.length || state.editing) return;
      const text =
        state.selected
          .filter((element): element is TextElement => element.type === "text")
          .map(element => plainText(element.paragraphs))
          .join("\n\n") ||
        state.selected.map(element => tRef.current(elementLabel(element, languageRef.current))).join(", ");
      memoryClipboard = { text, elements: structuredClone(state.selected) };
      event.clipboardData?.setData("text/plain", text);
      event.clipboardData?.setData(CLIPBOARD_TYPE, JSON.stringify(state.selected));
      event.preventDefault();
      if (cut && Date.now() - keyboardCutAt > 500) {
        arrangeRef.current("delete");
      }
    };
    const paste = (event: ClipboardEvent) => {
      const state = stateRef.current;
      if (typing(event.target) || state.dialog || state.editing) return;
      const transfer = event.clipboardData;
      if (!transfer) return;
      const file = Array.from(transfer.files).find(entry => entry.type.startsWith("image/"));
      if (file) {
        event.preventDefault();
        void uploadToMediaLibrary(file)
          .then(asset => {
            uploadedRef.current(asset);
            return pickedFromAsset(asset);
          })
          .then(image => placeRef.current(image, "insert"))
          .catch(error => toast(errorMessage(error, tRef.current), true));
        return;
      }
      const custom = transfer.getData(CLIPBOARD_TYPE);
      const text = transfer.getData("text/plain");
      let elements: FlyerElement[] | null = null;
      try {
        if (custom) elements = JSON.parse(custom) as FlyerElement[];
      } catch {
        elements = null;
      }
      if (!elements && memoryClipboard && memoryClipboard.text === text) elements = memoryClipboard.elements;
      if (elements?.length) {
        event.preventDefault();
        pasteElements(elements);
        return;
      }
      if (text.trim()) {
        event.preventDefault();
        textFromPaste.current(text);
      }
    };
    const onCopy = (event: ClipboardEvent) => copy(event, false);
    const onCut = (event: ClipboardEvent) => copy(event, true);
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("paste", paste);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("paste", paste);
    };
  }, [pasteElements, toast]);
  const arrangeRef = useRef(arrange);
  arrangeRef.current = arrange;
  const uploadedRef = useRef(onMediaUploaded);
  uploadedRef.current = onMediaUploaded;
  const tRef = useRef(t);
  tRef.current = t;
  const languageRef = useRef(language);
  languageRef.current = language;
  const placeRef = useRef(placeImage);
  placeRef.current = placeImage;
  /**
   * A picture file dropped on the editor goes into the media library and onto the page, like a pasted one. Without
   * this the browser would open the file and leave the editor.
   */
  function dropFiles(files: FileList) {
    if (stateRef.current.dialog) return;
    const file = Array.from(files).find(entry => entry.type.startsWith("image/")) ?? files[0];
    if (!file) return;
    void uploadToMediaLibrary(file)
      .then(asset => {
        uploadedRef.current(asset);
        return pickedFromAsset(asset);
      })
      .then(image => placeRef.current(image, "insert"))
      .catch(error => toast(errorMessage(error, tRef.current), true));
  }
  const textFromPaste = useRef((text: string) => {
    void text;
  });
  textFromPaste.current = (text: string) => {
    const w = Math.min(spec.width - 2 * SAFE_MARGIN_MM - 10, 90);
    insert({
      id: newId("text"),
      type: "text",
      ...centered(w, 10),
      w,
      h: 10,
      rotation: 0,
      opacity: 1,
      style: newTextStyle(),
      paragraphs: text
        .replace(/\r\n?/g, "\n")
        .split("\n")
        .map(line => ({ runs: [{ text: line }] })),
    });
  };

  // ---- Keyboard --------------------------------------------------------------------------------------------------
  const keyRef = useRef<(event: KeyboardEvent) => void>(() => undefined);
  keyRef.current = (event: KeyboardEvent) => {
    const state = stateRef.current;
    const target = event.target as HTMLElement | null;
    if (
      state.dialog ||
      (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName)))
    )
      return;
    if (target?.closest?.("dialog")) return;
    // A focused button keeps Enter and Space for itself (e.g. in the inspector or the Position popover).
    if ((event.key === "Enter" || event.key === " ") && target?.closest?.("button")) return;
    const mod = event.metaKey || event.ctrlKey;
    const key = event.key.toLowerCase();
    if (mod && key === "z") {
      event.preventDefault();
      if (event.shiftKey) redo();
      else undo();
      return;
    }
    if (mod && key === "y") {
      event.preventDefault();
      redo();
      return;
    }
    if (mod && key === "s") {
      event.preventDefault();
      void saveNow();
      return;
    }
    if (mod && key === "p") {
      event.preventDefault();
      setDialog({ kind: "export" });
      return;
    }
    if (mod && (key === "+" || key === "=")) {
      event.preventDefault();
      zoomStep(1);
      return;
    }
    if (mod && key === "-") {
      event.preventDefault();
      zoomStep(-1);
      return;
    }
    if (mod && key === "0") {
      event.preventDefault();
      setZoomMode("fit");
      return;
    }
    if (mod && key === "1") {
      event.preventDefault();
      setZoomMode(PHYSICAL);
      return;
    }
    if (mod && key === "a") {
      event.preventDefault();
      setSelection(state.panel?.elements.filter(element => !element.hidden).map(element => element.id) ?? []);
      return;
    }
    if (mod && key === "d") {
      event.preventDefault();
      arrange("duplicate");
      return;
    }
    if (mod && (key === "c" || key === "x") && state.selected.length) {
      // Also kept in memory and as plain text, because some browsers send no copy event without a text selection.
      const text =
        state.selected
          .filter((element): element is TextElement => element.type === "text")
          .map(element => plainText(element.paragraphs))
          .join("\n\n") || state.selected.map(element => t(elementLabel(element, language))).join(", ");
      memoryClipboard = { text, elements: structuredClone(state.selected) };
      void navigator.clipboard?.writeText(text).catch(() => undefined);
      if (key === "x") {
        keyboardCutAt = Date.now();
        arrange("delete");
      }
      return;
    }
    if (mod && key === "l") {
      event.preventDefault();
      arrange("lock");
      return;
    }
    if (mod && (key === "arrowup" || key === "arrowdown")) {
      event.preventDefault();
      arrange(event.shiftKey ? (key === "arrowup" ? "front" : "back") : key === "arrowup" ? "forward" : "backward");
      return;
    }
    if (event.key === "?" || (event.shiftKey && key === "ß")) {
      event.preventDefault();
      setDialog({ kind: "shortcuts" });
      return;
    }
    if (event.key === "Escape" && state.positionShown) {
      setPositionOpen(false);
      return;
    }
    if (event.key === "Escape") {
      if (state.editing) {
        setEditing(null);
        setPending(null);
        setTextSelection(null);
      } else if (state.cropId) setCropId(null);
      else setSelection([]);
      return;
    }
    if ((event.key === "Delete" || event.key === "Backspace") && state.selected.length) {
      event.preventDefault();
      arrange("delete");
      return;
    }
    if (event.key === "Enter" && state.single) {
      event.preventDefault();
      if (state.single.type === "text") setEditing({ id: state.single.id, initial: "end" });
      else if (state.single.type === "image") setCropId(state.single.id);
      return;
    }
    // Arrow keys a grid of choices already used (e.g. the tiles of "Grafiken") do not move the selection.
    if (event.key.startsWith("Arrow") && state.selected.length && !state.phone && !event.defaultPrevented) {
      event.preventDefault();
      const step = event.altKey ? 0.1 : event.shiftKey ? 10 : 1;
      nudge(
        event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0,
        event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0,
      );
    }
  };
  useEffect(() => {
    const handler = (event: KeyboardEvent) => keyRef.current(event);
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);

  // ---- Position popover (desktop) -------------------------------------------------------------------------------
  // Stays open while elements are picked and dragged on the page; closes with Esc, a click elsewhere or no selection.
  useEffect(() => {
    if (!selected.length) {
      setPositionOpen(false);
      setMultiSelect(false);
    }
  }, [selected.length]);
  useEffect(() => {
    if (!positionShown) return;
    const down = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (target && (positionRef.current?.contains(target) || stageRef.current?.contains(target))) return;
      setPositionOpen(false);
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [positionShown]);
  const closePosition = () => {
    setPositionOpen(false);
    positionRef.current?.querySelector<HTMLElement>("button")?.focus();
  };
  const closeShapes = () => {
    setShapeMenu(false);
    shapeMenuRef.current?.querySelector<HTMLElement>("button")?.focus();
  };
  const closeGraphics = () => {
    setGraphicMenu(false);
    graphicMenuRef.current?.querySelector<HTMLElement>("button")?.focus();
  };
  useEffect(() => {
    if (!graphicMenu) return;
    const down = (event: PointerEvent) => {
      if (!graphicMenuRef.current?.contains(event.target as Node)) setGraphicMenu(false);
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [graphicMenu]);
  useEffect(() => {
    if (!shapeMenu) return;
    const down = (event: PointerEvent) => {
      if (!shapeMenuRef.current?.contains(event.target as Node)) setShapeMenu(false);
    };
    document.addEventListener("pointerdown", down, true);
    return () => document.removeEventListener("pointerdown", down, true);
  }, [shapeMenu]);

  // ---- Touch: panels above the bar, the keyboard and keeping the selection in view ---------------------------------
  const selectionKey = selection.join(",");
  const tray = compact && trayState && trayState.for === selectionKey ? trayState.id : null;
  const toggleTray = (id: TrayId) => {
    setInspectorOpen(false);
    setTrayState(current => (current?.id === id && current.for === selectionKey ? null : { id, for: selectionKey }));
  };
  const closeTray = () => setTrayState(null);
  const cropping = Boolean(cropId && single?.id === cropId);
  const reduceMotion = useMedia("(prefers-reduced-motion: reduce)");
  // Height that sheets, panels or the lifted bar cover at the bottom of the view; the canvas adds as much scroll room.
  const [cover, setCover] = useState(0);
  useLayoutEffect(() => {
    const editor = editorRef.current;
    const stage = stageRef.current;
    if (!compact || !editor || !stage) {
      setCover(0);
      return;
    }
    const bottom = stage.getBoundingClientRect().bottom;
    let top = bottom;
    editor.querySelectorAll<HTMLElement>("[data-bottom-overlay]").forEach(node => {
      const rect = node.getBoundingClientRect();
      if (rect.height) top = Math.min(top, rect.top);
    });
    setCover(Math.max(0, Math.round(bottom - top)));
  });
  // A panel or the keyboard opened: scroll the selected element (or the text being typed) into the part still visible.
  // Waits while a finger is down, so a drag never moves under it.
  const revealId = editing?.id ?? (selection.length === 1 ? selection[0] : null);
  const pointers = useRef(0);
  useEffect(() => {
    const down = () => {
      pointers.current += 1;
    };
    const up = () => {
      pointers.current = Math.max(0, pointers.current - 1);
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, []);
  useEffect(() => {
    if (!compact || !revealId || (!cover && !keyboard.lift)) return;
    const reveal = () => {
      const stage = stageRef.current;
      const node = stage?.querySelector<HTMLElement>(`[data-element-id="${CSS.escape(revealId)}"]`);
      if (!stage || !node) return;
      const view = stage.getBoundingClientRect();
      const delta = revealDelta(node.getBoundingClientRect(), { top: view.top, bottom: view.bottom - cover });
      if (Math.abs(delta) > 1) stage.scrollBy({ top: delta, behavior: reduceMotion ? "auto" : "smooth" });
    };
    if (!pointers.current) {
      reveal();
      return;
    }
    const later = () => {
      window.removeEventListener("pointerup", later);
      window.removeEventListener("pointercancel", later);
      requestAnimationFrame(reveal);
    };
    window.addEventListener("pointerup", later);
    window.addEventListener("pointercancel", later);
    return () => {
      window.removeEventListener("pointerup", later);
      window.removeEventListener("pointercancel", later);
    };
  }, [cover, keyboard.lift, revealId, compact]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---- Rendering --------------------------------------------------------------------------------------------------
  if (loadError)
    return (
      <div className={styles.listPage}>
        <Notice tone="error">{loadError}</Notice>
        <Button onClick={onClose}>{t("Zurück zur Übersicht")}</Button>
      </div>
    );
  if (!doc || !panel || !spec)
    return (
      <div className={styles.loading} role="status">
        <LoaderCircle className="cms-spin" size={20} aria-hidden="true" />
        {t("Flyer wird geöffnet …")}
      </div>
    );

  const info = formatInfo[doc.type];
  const sheets = sheetsFor(doc.type, { orientation: doc.orientation });
  const statusText = t(
    save === "saved"
      ? "Gespeichert"
      : save === "saving"
        ? "Wird gespeichert …"
        : save === "dirty"
          ? "Nicht gespeichert"
          : save === "conflict"
            ? "In anderem Fenster geändert"
            : "Speichern fehlgeschlagen",
  );
  const mod = isMac() ? "⌘" : t("Strg");
  const zoomLabel = `${Math.round((zoom / PHYSICAL) * 100)} %`;
  const multiPage = specs.length > 1;
  const editingText = Boolean(editing && activeText);
  const showBar = compact && (phone || selected.length > 0 || Boolean(editing));
  const stopEditing = () => {
    setEditing(null);
    setPending(null);
    setTextSelection(null);
  };
  const done = () => {
    if (cropId) setCropId(null);
    else if (editing) stopEditing();
    else {
      setSelection([]);
      setMultiSelect(false);
      setInspectorOpen(false);
      closeTray();
    }
  };
  const pickPanel = (next: string) => {
    selectPanel(next);
    if (tray === "pages") closeTray();
  };

  const foldMap = (info.folded || sheets.length > 1) && (
    <section className={styles.foldMap} aria-label={t("Faltplan")}>
      <h2 className={styles.sectionTitle}>{t("Faltplan")}</h2>
      {sheets.map(sheet => (
        <div key={sheet.id} className={styles.sheet}>
          <span className={styles.sheetLabel}>{t(sheet.label)}</span>
          <div className={styles.sheetStrip}>
            {sheet.placements.map(placement => {
              const entry = specs.find(item => item.id === placement.panel)!;
              return (
                <button
                  key={placement.panel}
                  type="button"
                  className={styles.sheetPanel}
                  style={{ flex: entry.width }}
                  aria-current={entry.id === panel.id}
                  aria-label={`${t(entry.label)} (${t(sheet.label)})`}
                  onClick={() => pickPanel(entry.id)}
                >
                  {t(entry.label)}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </section>
  );
  const pageList = (box: [number, number], strip = false) => (
    <ol className={styles.panelList} data-strip={strip || undefined}>
      {specs.map(entry => {
        const page = doc.panels.find(item => item.id === entry.id)!;
        const scale = Math.min(box[0] / entry.width, box[1] / entry.height) / 8;
        return (
          <li key={entry.id}>
            <button
              type="button"
              className={styles.panelItem}
              aria-current={entry.id === panel.id}
              onClick={() => pickPanel(entry.id)}
            >
              <span className={styles.panelThumb}>
                <PanelView panel={page} width={entry.width} height={entry.height} scale={scale} />
              </span>
              <span>
                <strong>{t(entry.label)}</strong>
                {!strip && <small>{t(entry.hint)}</small>}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
  const layers = (
    <section className={styles.layersSection} aria-label={t("Ebenen dieser Seite")}>
      <h2 className={styles.sectionTitle}>{t("Ebenen")}</h2>
      {panel.elements.length ? (
        <ul className={styles.layerList}>
          {[...panel.elements].reverse().map(element => (
            <li
              key={element.id}
              className={styles.layer}
              data-selected={selection.includes(element.id)}
              data-hidden={element.hidden || undefined}
            >
              <button
                type="button"
                className={styles.layerName}
                aria-pressed={selection.includes(element.id)}
                onClick={event => {
                  setEditing(null);
                  setSelection(
                    event.shiftKey
                      ? selection.includes(element.id)
                        ? selection.filter(entry => entry !== element.id)
                        : [...selection, element.id]
                      : [element.id],
                  );
                }}
              >
                <span>{layerName(element, t, language)}</span>
              </button>
              <button
                type="button"
                aria-label={t(element.hidden ? "{layer} einblenden" : "{layer} ausblenden", {
                  layer: layerName(element, t, language),
                })}
                title={element.hidden ? t("Einblenden") : t("Ausblenden")}
                onClick={() => updateElements({ [element.id]: { hidden: element.hidden ? undefined : true } })}
              >
                {element.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
              <button
                type="button"
                aria-label={t(element.locked ? "{layer} entsperren" : "{layer} sperren", {
                  layer: layerName(element, t, language),
                })}
                title={element.locked ? t("Entsperren") : t("Sperren")}
                onClick={() => updateElements({ [element.id]: { locked: element.locked ? undefined : true } })}
              >
                {element.locked ? <Lock size={15} /> : <Unlock size={15} />}
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className={styles.hint}>{t("Diese Seite ist noch leer.")}</p>
      )}
    </section>
  );

  return (
    <div
      ref={editorRef}
      className={styles.editor}
      onDragOver={event => {
        // The image picker has its own drop area; it answers first.
        if (!Array.from(event.dataTransfer.types).includes("Files") || event.defaultPrevented) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = stateRef.current.dialog ? "none" : "copy";
      }}
      onDrop={event => {
        if (!Array.from(event.dataTransfer.types).includes("Files") || event.defaultPrevented) return;
        event.preventDefault();
        dropFiles(event.dataTransfer.files);
      }}
      data-bar={showBar && !phone ? "floating" : undefined}
      data-single-page={!multiPage || undefined}
      data-keyboard={keyboard.lift > 0 || undefined}
      style={
        {
          "--fs-lift": `${keyboard.lift}px`,
          ...(keyboard.visible ? { "--fs-visible": `${keyboard.visible}px` } : {}),
        } as CSSProperties
      }
    >
      <div className={styles.toolbar} role="toolbar" aria-label={t("Flyer bearbeiten")}>
        <h1 className={styles.srOnly}>{t("Flyer bearbeiten: {name}", { name })}</h1>
        <div className={styles.toolGroup}>
          <button
            type="button"
            className={`${styles.tool} ${styles.iconTool}`}
            aria-label={t("Zurück zu allen Flyern")}
            title={t("Alle Flyer")}
            onClick={() => void leave()}
          >
            <ChevronLeft size={20} />
          </button>
        </div>
        <div className={styles.title}>
          <input
            className={styles.nameInput}
            aria-label={t("Name des Flyers")}
            value={name}
            maxLength={120}
            onChange={event => {
              setName(event.target.value);
              nameRef.current = event.target.value;
            }}
            onKeyDown={event => {
              if (event.key === "Enter") (event.target as HTMLInputElement).blur();
            }}
          />
          <span className={styles.status} data-state={save} role="status" title={statusText}>
            <span className={styles.statusText}>{statusText}</span>
          </span>
          {save === "error" && (
            <button type="button" className={styles.small} onClick={() => void saveNow()}>
              {t("Erneut versuchen")}
            </button>
          )}
        </div>
        <div className={styles.divider} aria-hidden="true" />
        <div className={styles.toolGroup}>
          <button
            type="button"
            className={`${styles.tool} ${styles.iconTool}`}
            aria-label={t("Rückgängig")}
            title={t("Rückgängig ({keys})", { keys: `${mod}+Z` })}
            disabled={!historyState.undo}
            onClick={undo}
          >
            <Undo2 size={18} />
          </button>
          <button
            type="button"
            className={`${styles.tool} ${styles.iconTool}`}
            aria-label={t("Wiederholen")}
            title={t("Wiederholen ({keys})", { keys: `${mod}+⇧+Z` })}
            disabled={!historyState.redo}
            onClick={redo}
          >
            <Redo2 size={18} />
          </button>
        </div>
        <div className={`${styles.divider} ${styles.desktopOnly}`} aria-hidden="true" />
        <div className={`${styles.toolGroup} ${styles.desktopOnly}`} role="group" aria-label={t("Einfügen")}>
          <button type="button" className={styles.tool} onClick={addText}>
            <Type size={18} aria-hidden="true" />
            <span className={styles.toolLabel}>{t("Text")}</span>
          </button>
          <button type="button" className={styles.tool} onClick={() => setDialog({ kind: "image", target: "insert" })}>
            <ImageIcon size={18} aria-hidden="true" />
            <span className={styles.toolLabel}>{t("Bild")}</span>
          </button>
          <div ref={shapeMenuRef} style={{ position: "relative" }}>
            <button
              type="button"
              className={styles.tool}
              aria-expanded={shapeMenu}
              aria-haspopup="dialog"
              aria-controls={shapeMenu ? "fs-shapes" : undefined}
              onClick={() => setShapeMenu(open => !open)}
            >
              <Shapes size={18} aria-hidden="true" />
              <span className={styles.toolLabel}>{t("Form")}</span>
            </button>
            {shapeMenu && (
              <section
                id="fs-shapes"
                className={styles.shapePopover}
                role="dialog"
                aria-labelledby="fs-shapes-title"
                onKeyDown={event => {
                  if (event.key === "Escape") {
                    event.stopPropagation();
                    closeShapes();
                  }
                }}
              >
                <div className={styles.positionHead}>
                  <h2 id="fs-shapes-title">{t("Form einfügen")}</h2>
                  <button
                    type="button"
                    className={`${styles.tool} ${styles.iconTool}`}
                    aria-label={t("Form einfügen schließen")}
                    title={t("Schließen (Esc)")}
                    onClick={closeShapes}
                  >
                    <X size={17} />
                  </button>
                </div>
                <ShapeChooser onPick={addShape} autoFocus />
              </section>
            )}
          </div>
          <div ref={graphicMenuRef} style={{ position: "relative" }}>
            <button
              type="button"
              className={styles.tool}
              data-help="flyer-tool-graphics"
              aria-expanded={graphicMenu}
              aria-haspopup="dialog"
              aria-controls={graphicMenu ? "fs-graphics" : undefined}
              onClick={() => setGraphicMenu(open => !open)}
            >
              <Sparkles size={18} aria-hidden="true" />
              <span className={styles.toolLabel}>{t("Grafiken")}</span>
            </button>
            {graphicMenu && (
              <section
                id="fs-graphics"
                data-help="flyer-graphics"
                className={`${styles.shapePopover} ${graphicStyles.popover}`}
                role="dialog"
                aria-labelledby="fs-graphics-title"
                onKeyDown={event => {
                  if (event.key === "Escape") {
                    event.stopPropagation();
                    closeGraphics();
                  }
                }}
              >
                <div className={styles.positionHead}>
                  <h2 id="fs-graphics-title">{t("Grafik einfügen")}</h2>
                  <button
                    type="button"
                    className={`${styles.tool} ${styles.iconTool}`}
                    aria-label={t("Grafik einfügen schließen")}
                    title={t("Schließen (Esc)")}
                    onClick={closeGraphics}
                  >
                    <X size={17} />
                  </button>
                </div>
                <GraphicChooser onPick={addGraphic} background={panel.background.color} autoFocus />
              </section>
            )}
          </div>
          <button type="button" className={styles.tool} onClick={() => addIcon()}>
            <Smile size={18} aria-hidden="true" />
            <span className={styles.toolLabel}>{t("Symbol")}</span>
          </button>
          <button type="button" className={styles.tool} onClick={addQr}>
            <QrCode size={18} aria-hidden="true" />
            <span className={styles.toolLabel}>{t("QR-Code")}</span>
          </button>
          <button type="button" className={styles.tool} onClick={() => void addLogo()}>
            <LogoGlyph />
            <span className={styles.toolLabel}>{t("Logo")}</span>
          </button>
        </div>
        <div className={styles.spacer} />
        {!compact && selected.length > 0 && (
          <div ref={positionRef} className={styles.positionTool}>
            <button
              type="button"
              className={styles.tool}
              data-help="flyer-tool-position"
              aria-expanded={positionShown}
              aria-haspopup="dialog"
              aria-controls={positionShown ? "fs-position" : undefined}
              title={t("Ausrichten, zentrieren, verteilen und Ebenen")}
              onClick={() => setPositionOpen(open => !open)}
            >
              <Move size={18} aria-hidden="true" />
              <span className={styles.toolLabel}>{t("Position")}</span>
            </button>
            {positionShown && (
              <section
                id="fs-position"
                data-help="flyer-position"
                className={styles.positionPopover}
                role="dialog"
                aria-labelledby="fs-position-title"
                onKeyDown={event => {
                  if (event.key === "Escape") {
                    event.stopPropagation();
                    closePosition();
                  }
                }}
              >
                <div className={styles.positionHead}>
                  <h2 id="fs-position-title">{t("Position")}</h2>
                  <button
                    type="button"
                    className={`${styles.tool} ${styles.iconTool}`}
                    aria-label={t("Position schließen")}
                    title={t("Schließen (Esc)")}
                    onClick={closePosition}
                  >
                    <X size={17} />
                  </button>
                </div>
                <PositionControls
                  selected={selected}
                  alignTo={alignTo}
                  onAlignTo={setAlignTo}
                  onAlign={align}
                  onCenter={centerPage}
                  onDistribute={distribute}
                  onLayer={arrange}
                  mod={mod}
                />
              </section>
            )}
          </div>
        )}
        <div className={`${styles.zoom} ${styles.desktopOnly}`} role="group" aria-label={t("Zoom")}>
          <button
            type="button"
            className={`${styles.tool} ${styles.iconTool}`}
            aria-label={t("Verkleinern")}
            title={t("Verkleinern ({keys})", { keys: `${mod}+−` })}
            onClick={() => zoomStep(-1)}
          >
            <Minus size={16} />
          </button>
          <button
            type="button"
            className={styles.zoomValue}
            aria-label={t("Zoom {value}. Klicken zum Einpassen", { value: zoomLabel })}
            title={
              zoomMode === "fit"
                ? t("Tatsächliche Größe ({keys})", { keys: `${mod}+1` })
                : t("Einpassen ({keys})", { keys: `${mod}+0` })
            }
            onClick={() => setZoomMode(zoomMode === "fit" ? PHYSICAL : "fit")}
          >
            {zoomMode === "fit" ? t("Einpassen") : zoomLabel}
          </button>
          <button
            type="button"
            className={`${styles.tool} ${styles.iconTool}`}
            aria-label={t("Vergrößern")}
            title={t("Vergrößern ({keys})", { keys: `${mod}+＋` })}
            onClick={() => zoomStep(1)}
          >
            <Plus size={16} />
          </button>
        </div>
        <button
          type="button"
          className={`${styles.tool} ${styles.iconTool} ${styles.desktopOnly}`}
          aria-pressed={guides}
          aria-label={guides ? t("Hilfslinien ausblenden") : t("Hilfslinien zeigen")}
          title={t("Rand, Falz und Sicherheitsabstand")}
          onClick={() => setGuides(value => !value)}
        >
          {guides ? <Eye size={18} /> : <EyeOff size={18} />}
        </button>
        <button
          type="button"
          className={`${styles.tool} ${styles.iconTool} ${styles.desktopOnly}`}
          aria-label={t("Tastaturkürzel")}
          title={t("Tastaturkürzel (?)")}
          onClick={() => setDialog({ kind: "shortcuts" })}
        >
          <Keyboard size={18} />
        </button>
        <button
          type="button"
          className={`${styles.tool} ${styles.iconTool} ${styles.sheetToggle}`}
          aria-pressed={inspectorOpen}
          aria-label={t("Eigenschaften")}
          title={t("Eigenschaften")}
          onClick={() => setInspectorOpen(open => !open)}
        >
          <PanelRight size={18} />
        </button>
        <button
          type="button"
          className={styles.primary}
          data-help="flyer-pdf"
          onClick={() => setDialog({ kind: "export" })}
        >
          <Download size={17} aria-hidden="true" />
          <span>
            PDF<span className={styles.desktopOnly}> {t("laden")}</span>
          </span>
        </button>
      </div>

      {phone ? (
        multiPage && (
          <nav className={styles.navigator} aria-label={t("Seiten des Flyers")}>
            {pageList([18, 24], true)}
          </nav>
        )
      ) : (
        <nav className={styles.navigator} aria-label={t("Seiten des Flyers")}>
          {foldMap}
          <section>
            <h2 className={`${styles.sectionTitle} ${styles.desktopOnly}`}>{t("Seiten in Leserichtung")}</h2>
            {pageList([52, 60])}
          </section>
          {layers}
        </nav>
      )}

      <div
        ref={stageRef}
        className={styles.stage}
        tabIndex={0}
        role="region"
        aria-label={t(
          compact
            ? "Arbeitsfläche: {page}. Elemente mit der Maus oder per Touch verschieben, mit den Pfeiltasten in Millimeterschritten. Mit zwei Fingern zoomen."
            : "Arbeitsfläche: {page}. Elemente mit der Maus oder per Touch verschieben, mit den Pfeiltasten in Millimeterschritten.",
          { page: t(spec.label) },
        )}
      >
        <Canvas
          panel={panel}
          spec={spec}
          zoom={zoom}
          selection={selection}
          editingId={editing?.id ?? null}
          cropId={cropId}
          showGuides={guides}
          pad={pad}
          extraBottom={cover}
          coarse={coarse}
          addMode={compact && multiSelect}
          zoomLimits={zoomLimits}
          onZoom={onPinch}
          editInitial={editing?.initial ?? "end"}
          textSelection={textSelection}
          pendingStyle={pending}
          stageRef={stageRef}
          onSelect={ids => {
            setSelection(ids);
            if (!ids.length) {
              setPending(null);
              if (phone) setInspectorOpen(false);
            }
          }}
          onChange={(updates, key) => updateElements(updates, key)}
          onAutoHeight={heights => {
            const current = docRef.current;
            if (!current) return;
            silent({
              ...current,
              panels: current.panels.map(entry =>
                entry.id === panel.id
                  ? {
                      ...entry,
                      elements: entry.elements.map(element =>
                        heights[element.id] ? { ...element, h: heights[element.id] } : element,
                      ),
                    }
                  : entry,
              ),
            });
          }}
          onEdit={(elementId, initial) => {
            setCropId(null);
            setSelection([elementId]);
            setPending(null);
            setEditing({ id: elementId, initial });
          }}
          onStopEdit={stopEditing}
          onCrop={elementId => {
            setCropId(elementId);
            if (elementId) setSelection([elementId]);
          }}
          onTextChange={(elementId, paragraphs: Paragraph[], kind) =>
            updateElements({ [elementId]: { paragraphs } }, kind === "typing" ? `type-${elementId}` : "")
          }
          onTextSelection={setTextSelection}
          onPendingUsed={() => setPending(null)}
          onFormat={format}
          onUndo={undo}
          onRedo={redo}
          onZoomStep={direction => zoomStep(direction)}
        />
        {cropId && !compact && (
          <div className={styles.cropHint} role="status">
            {t("Bild ziehen, um den Ausschnitt zu verschieben.")}{" "}
            <Button onClick={() => setCropId(null)}>{t("Fertig")}</Button>
          </div>
        )}
      </div>
      {compact && zoomMode !== "fit" && (
        <button
          type="button"
          className={styles.zoomChip}
          aria-label={t("Zoom {value}. Auf Bildschirmgröße einpassen", { value: zoomLabel })}
          onClick={() => setZoomMode("fit")}
        >
          {zoomLabel}
        </button>
      )}

      <Inspector
        panel={panel}
        spec={spec}
        selected={selected}
        text={textInfo}
        usedFonts={usedFonts}
        extraSwatches={extraSwatches}
        open={inspectorOpen}
        onClose={() => setInspectorOpen(false)}
        onUpdate={updateElements}
        onPanel={(patch, key) => mapPanel(entry => ({ ...entry, background: { ...entry.background, ...patch } }), key)}
        onTextStyle={applyTextStyle}
        onParagraph={applyParagraph}
        onTextBox={applyTextBox}
        onArrange={arrange}
        onAlign={align}
        onCenter={centerPage}
        onDistribute={distribute}
        alignTo={alignTo}
        onAlignTo={setAlignTo}
        mod={mod}
        onToBack={toBackground}
        onFillPage={fillPage}
        lockBackground={lockBackground}
        onLockBackground={setLockBackground}
        onPickImage={target => setDialog({ kind: "image", target })}
        onCrop={elementId => {
          setCropId(elementId);
          setEditing(null);
        }}
        cropId={cropId}
        showGuides={guides}
        onGuides={setGuides}
        touch={coarse}
      />

      {showBar && (
        <div
          className={styles.touchBar}
          data-variant={phone ? "docked" : "floating"}
          data-bottom-overlay={!phone || keyboard.lift > 0 || undefined}
        >
          {selected.length || editing ? (
            <>
              <ContextBar
                selected={selected}
                editingText={editingText}
                text={textInfo}
                tray={tray}
                cropping={cropping}
                inspectorOpen={inspectorOpen}
                onTray={toggleTray}
                onEdit={() => single && setEditing({ id: single.id, initial: "end" })}
                onFormat={format}
                onAlign={() => applyParagraph({ align: nextAlignment(textInfo?.align) })}
                onList={() => {
                  const order = ["none", "bullet", "dash", "number"] as const;
                  const next = order[(order.indexOf(textInfo?.list ?? "none") + 1) % order.length];
                  applyParagraph({ list: next === "none" ? null : next });
                }}
                onCrop={() => {
                  if (!single) return;
                  setTrayState(null);
                  setInspectorOpen(false);
                  setCropId(cropping ? null : single.id);
                }}
                onReplace={() => setDialog({ kind: "image", target: "replace" })}
                onArrange={arrange}
                onMore={() => {
                  setTrayState(null);
                  setInspectorOpen(open => !open);
                }}
                onFillPage={fillPage}
                onToBack={toBackground}
                multiSelect={multiSelect}
                onMultiSelect={() => {
                  const next = !multiSelect;
                  setMultiSelect(next);
                  setAnnouncement(
                    next
                      ? t("Mehrere auswählen: weitere Elemente antippen, um sie hinzuzufügen oder abzuwählen")
                      : t("Mehrere auswählen beendet"),
                  );
                }}
              />
              <DoneButton onClick={done} />
            </>
          ) : (
            <ToolDock
              tray={tray}
              onTray={toggleTray}
              pages={multiPage}
              onText={addText}
              onImage={() => setDialog({ kind: "image", target: "insert" })}
              onQr={addQr}
              onLogo={() => void addLogo()}
            />
          )}
        </div>
      )}

      {tray === "shapes" && (
        <Tray title={t("Form einfügen")} onClose={closeTray} wide>
          <ShapeChooser onPick={addShape} touch />
        </Tray>
      )}
      {tray === "icons" && (
        <Tray title={t("Symbol einfügen")} onClose={closeTray} wide>
          <IconChooser onPick={icon => addIcon(icon)} />
        </Tray>
      )}
      {tray === "graphics" && (
        <Tray title={t("Grafik einfügen")} onClose={closeTray} wide>
          <GraphicChooser onPick={addGraphic} background={panel.background.color} touch />
        </Tray>
      )}
      {tray === "position" && selected.length > 0 && (
        <Tray title={t("Position")} onClose={closeTray}>
          <PositionControls
            selected={selected}
            alignTo={alignTo}
            onAlignTo={setAlignTo}
            onAlign={align}
            onCenter={centerPage}
            onDistribute={distribute}
            onLayer={arrange}
            touch
          />
        </Tray>
      )}
      {tray === "background" && (
        <Tray title={t("Hintergrund: {page}", { page: t(spec.label) })} onClose={closeTray}>
          <BackgroundFields
            panel={panel}
            extraSwatches={extraSwatches}
            onPickImage={target => setDialog({ kind: "image", target })}
            onPanel={(patch, key) =>
              mapPanel(entry => ({ ...entry, background: { ...entry.background, ...patch } }), key)
            }
          />
        </Tray>
      )}
      {tray === "pages" && (
        <Tray title={multiPage ? t("Seiten und Ebenen") : t("Ebenen")} onClose={closeTray} wide>
          {multiPage && (
            <>
              {foldMap}
              <section aria-label={t("Seiten in Leserichtung")}>{pageList([52, 60])}</section>
            </>
          )}
          {layers}
          <Toggle
            checked={guides}
            onChange={setGuides}
            label={t("Hilfslinien zeigen")}
            hint={t("Rand, Falz und Sicherheitsabstand. Erscheinen nicht im PDF.")}
          />
        </Tray>
      )}
      {compact && single && (
        <ElementTray
          tray={tray}
          element={single}
          text={textInfo}
          usedFonts={usedFonts}
          editing={editingText}
          extraSwatches={extraSwatches}
          onClose={closeTray}
          onUpdate={updateElements}
          onTextStyle={applyTextStyle}
          cropping={cropping}
          onStopCrop={() => setCropId(null)}
        />
      )}
      {compact && tray && selected.length > 1 && selected.every(element => element.type === "shape") && (
        <ElementTray
          tray={tray}
          element={selected[0]}
          shapes={selected as ShapeElement[]}
          text={null}
          usedFonts={usedFonts}
          editing={false}
          extraSwatches={extraSwatches}
          onClose={closeTray}
          onUpdate={updateElements}
          onTextStyle={applyTextStyle}
          cropping={false}
          onStopCrop={() => setCropId(null)}
        />
      )}

      <p className={styles.srOnly} aria-live="polite">
        {announcement}
      </p>

      {save === "conflict" && (
        <div
          style={{
            position: "fixed",
            left: "50%",
            top: 72,
            transform: "translateX(-50%)",
            zIndex: 60,
            width: "min(560px, calc(100vw - 24px))",
          }}
        >
          <Notice tone="error">
            <div className="cms-conflict">
              <span>
                {t(
                  "Dieser Flyer wurde inzwischen an anderer Stelle gespeichert. Laden Sie den aktuellen Stand oder speichern Sie Ihre Fassung bewusst darüber.",
                )}
              </span>
              <div className="cms-row">
                <Button onClick={() => void reloadLatest()}>{t("Aktuellen Stand laden")}</Button>
                <Button variant="primary" onClick={() => void saveNow(true)}>
                  {t("Meine Fassung speichern")}
                </Button>
              </div>
            </div>
          </Notice>
        </div>
      )}

      {dialog?.kind === "image" && (
        <ImagePicker
          title={t(
            dialog.target === "background"
              ? "Hintergrundbild wählen"
              : dialog.target === "replace"
                ? "Bild ersetzen"
                : "Bild einfügen",
          )}
          media={media}
          onUploaded={onMediaUploaded}
          onClose={() => setDialog(null)}
          onPick={image => placeImage(image, dialog.target)}
        />
      )}
      {dialog?.kind === "export" && (
        <ExportDialog
          name={name.trim() || "Flyer"}
          doc={doc}
          author={office.legalName || office.name}
          onClose={() => setDialog(null)}
          onDone={fileName => toast(t("„{file}“ wurde erstellt.", { file: fileName }))}
        />
      )}
      {dialog?.kind === "shortcuts" && (
        <Modal title={t("Tastaturkürzel")} onClose={() => setDialog(null)} wide>
          <dl className={styles.shortcuts}>
            {shortcutList(mod, t).map(([label, keys]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {keys.split(" ").map((key, index) => (
                    <span key={index}>
                      {index > 0 && " "}
                      <kbd>{key}</kbd>
                    </span>
                  ))}
                </dd>
              </div>
            ))}
          </dl>
          <p className={styles.hint} style={{ marginTop: 14 }}>
            {t(
              "Beim Verschieben und Skalieren rasten Elemente an Seitenrand, Seitenmitte, Sicherheitsabstand, Falz, anderen Elementen und gleichen Abständen ein; pinke Linien zeigen, woran. Halten Sie Alt (⌥), um frei zu verschieben, und ⇧ beim Drehen für 15°-Schritte. Ausrichten, zentrieren und verteilen: „Position“ in der Werkzeugleiste.",
            )}
          </p>
        </Modal>
      )}
    </div>
  );
}

/** The panel a context bar button opened for one element (or several shapes). */
function ElementTray({
  tray,
  element,
  shapes,
  text,
  usedFonts,
  editing,
  extraSwatches,
  onClose,
  onUpdate,
  onTextStyle,
  cropping,
  onStopCrop,
}: {
  tray: TrayId | null;
  element: FlyerElement;
  shapes?: ShapeElement[];
  text: TextInfo | null;
  usedFonts: FlyerFontId[];
  editing: boolean;
  extraSwatches: SwatchColor[];
  onClose: () => void;
  onUpdate: (updates: ElementUpdates, key?: string) => void;
  onTextStyle: (patch: RunPatch) => void;
  cropping: boolean;
  onStopCrop: () => void;
}) {
  const { t, number: fmt } = useFlyerText();
  const { siteFonts } = useFlyerBrand();
  if (cropping && element.type === "image")
    return (
      <Tray title={t("Bildausschnitt")} onClose={onStopCrop}>
        <p className={styles.hint}>{t("Ziehen Sie das Bild mit dem Finger, um den sichtbaren Teil zu wählen.")}</p>
        <SliderField
          label={t("Vergrößerung")}
          value={element.crop.zoom}
          min={1}
          max={6}
          step={0.05}
          format={value => `${fmt(value * 100)} %`}
          onChange={zoom => onUpdate({ [element.id]: { crop: { ...element.crop, zoom } } }, `zoom-${element.id}`)}
        />
      </Tray>
    );
  if (!tray) return null;
  const key = `${tray}-${element.id}`;
  if (element.type === "text" && text && (tray === "font" || tray === "color")) {
    const pick = <T,>(values: T[]) => ({ value: values[0], mixed: values.some(value => value !== values[0]) });
    const font = pick(text.styles.map(style => style.font));
    const weight = pick(text.styles.map(style => style.weight));
    const size = pick(text.styles.map(style => style.size));
    const color = pick(text.styles.map(style => style.color));
    const scope = t(
      text.scope === "selection"
        ? "Gilt für den markierten Text."
        : text.scope === "caret"
          ? "Gilt für das Wort an der Einfügemarke."
          : "Gilt für das ganze Textfeld.",
    );
    if (tray === "color")
      return (
        <Tray title={t("Textfarbe")} onClose={onClose} keepTextFocus={editing}>
          <p className={styles.hint}>{scope}</p>
          <ColorField
            label={t("Farbe")}
            value={color.value}
            mixed={color.mixed}
            extra={extraSwatches}
            onChange={value => value && onTextStyle({ color: value })}
          />
        </Tray>
      );
    return (
      <Tray title={t("Schrift")} onClose={onClose} keepTextFocus={editing} wide>
        <p className={styles.hint}>{scope}</p>
        <div className={styles.numberRow}>
          <SelectField
            label={t("Stärke")}
            value={String(weight.value)}
            mixed={weight.mixed}
            options={FLYER_FONTS[font.value].weights.map(value => ({
              value: String(value),
              label: WEIGHT_LABELS[value] ?? String(value),
            }))}
            onChange={value => onTextStyle({ weight: Number(value) })}
          />
          <div className={styles.field}>
            <span>{t("Größe")}</span>
            <Stepper
              label={t("Schriftgröße")}
              value={size.mixed ? t("gemischt") : fmt(size.value)}
              unit={size.mixed ? undefined : "pt"}
              onStep={direction => onTextStyle({ size: stepFontSize(size.value, direction) })}
            />
          </div>
        </div>
        <FontPicker
          value={font.value}
          mixed={font.mixed}
          used={usedFonts}
          site={siteFonts}
          onChange={value => onTextStyle({ font: value })}
          inline
          touch
        />
      </Tray>
    );
  }
  if (element.type === "image" && tray === "radius")
    return (
      <Tray title={t("Ecken abrunden")} onClose={onClose}>
        <SliderField
          label={t("Rundung")}
          value={element.radius}
          min={0}
          max={Math.floor(Math.min(element.w, element.h) / 2)}
          step={0.5}
          format={value => `${fmt(value)} mm`}
          onChange={radius => onUpdate({ [element.id]: { radius } }, key)}
        />
      </Tray>
    );
  if (element.type === "shape" && (tray === "fill" || tray === "stroke" || tray === "ends" || tray === "radius")) {
    const all = shapes ?? [element];
    const strokes = all.every(shape => isStrokeShape(shape.shape));
    if (tray === "fill")
      return (
        <Tray title={t("Füllung")} onClose={onClose}>
          <ColorField
            label={t("Farbe")}
            value={element.fill}
            allowNone
            extra={extraSwatches}
            onChange={fill =>
              onUpdate(
                Object.fromEntries(all.map(shape => [shape.id, { fill }])),
                `fill-${all.map(shape => shape.id).join()}`,
              )
            }
          />
        </Tray>
      );
    if (tray === "ends")
      return (
        <Tray title={t("Pfeilspitzen und Enden")} onClose={onClose}>
          <LineEndFields shapes={all.filter(shape => isLineShape(shape.shape))} onUpdate={onUpdate} touch />
        </Tray>
      );
    if (tray === "radius")
      return (
        <Tray title={t("Ecken abrunden")} onClose={onClose}>
          <SliderField
            label={t("Rundung")}
            value={element.radius}
            min={0}
            max={Math.max(1, Math.floor(Math.min(element.w, element.h) / 2))}
            step={0.5}
            format={value => `${fmt(value)} mm`}
            onChange={radius =>
              onUpdate(Object.fromEntries(all.map(shape => [shape.id, { radius }])), `radius-${element.id}`)
            }
          />
        </Tray>
      );
    const widthField = (set: (strokeWidth: number) => void) => (
      <div className={styles.field}>
        <span>{t("Stärke")}</span>
        <Stepper
          label={t("Linienstärke")}
          value={fmt(element.strokeWidth)}
          unit="pt"
          onStep={direction =>
            set(
              Math.max(
                strokes ? 0.25 : 0,
                Math.min(
                  60,
                  Math.round((element.strokeWidth + direction * (element.strokeWidth < 2 ? 0.25 : 1)) * 100) / 100,
                ),
              ),
            )
          }
        />
      </div>
    );
    return (
      <Tray title={strokes ? t("Linie") : t("Kontur")} onClose={onClose}>
        <StrokeFields shapes={all} onUpdate={onUpdate} extraSwatches={extraSwatches} widthField={widthField} />
      </Tray>
    );
  }
  if (element.type === "icon") {
    if (tray === "icon")
      return (
        <Tray title={t("Symbol wählen")} onClose={onClose} wide>
          <IconChooser value={element.icon} onPick={icon => onUpdate({ [element.id]: { icon } })} />
        </Tray>
      );
    if (tray === "color")
      return (
        <Tray title={t("Farbe")} onClose={onClose}>
          <ColorField
            label={t("Farbe des Symbols")}
            value={element.color}
            extra={extraSwatches}
            onChange={color => color && onUpdate({ [element.id]: { color } }, key)}
          />
        </Tray>
      );
    if (tray === "stroke")
      return (
        <Tray title={t("Strichstärke")} onClose={onClose}>
          <SliderField
            label={t("Stärke")}
            value={element.strokeWidth}
            min={0.5}
            max={4}
            step={0.25}
            format={value => fmt(value)}
            onChange={strokeWidth => onUpdate({ [element.id]: { strokeWidth } }, key)}
          />
        </Tray>
      );
  }
  if (element.type === "qr") {
    if (tray === "qr")
      return (
        <Tray title={t("Inhalt des QR-Codes")} onClose={onClose}>
          <QrFields element={element} onUpdate={onUpdate} />
        </Tray>
      );
    if (tray === "color")
      return (
        <Tray title={t("Farben des QR-Codes")} onClose={onClose}>
          <ColorField
            label={t("Farbe")}
            value={element.color}
            extra={extraSwatches}
            onChange={color => color && onUpdate({ [element.id]: { color } }, key)}
          />
          <ColorField
            label={t("Hintergrund")}
            value={element.background}
            allowNone
            extra={extraSwatches}
            onChange={background => onUpdate({ [element.id]: { background } }, key)}
          />
        </Tray>
      );
  }
  if (element.type === "logo" && tray === "logo")
    return (
      <Tray title={t("Logo")} onClose={onClose}>
        <LogoFields element={element} onUpdate={onUpdate} />
      </Tray>
    );
  if (element.type === "graphic" && (tray === "colors" || tray === "style"))
    return (
      <GraphicTray tray={tray} element={element} extraSwatches={extraSwatches} onClose={onClose} onUpdate={onUpdate} />
    );
  return null;
}

/** The "Farben" and "Stil" panels of a graphic on touch screens. */
function GraphicTray({
  tray,
  element,
  extraSwatches,
  onClose,
  onUpdate,
}: {
  tray: "colors" | "style";
  element: GraphicElement;
  extraSwatches: SwatchColor[];
  onClose: () => void;
  onUpdate: (updates: ElementUpdates, key?: string) => void;
}) {
  const { t } = useFlyerText();
  const def = useGraphicCatalog()?.get(element.graphic);
  if (!def) return null;
  return tray === "colors" ? (
    <Tray title={t("Farben der Grafik")} onClose={onClose}>
      <GraphicColorFields element={element} def={def} onUpdate={onUpdate} extraSwatches={extraSwatches} touch />
    </Tray>
  ) : (
    <Tray title={t("Stil der Grafik")} onClose={onClose}>
      <GraphicStyleFields element={element} def={def} onUpdate={onUpdate} touch />
    </Tray>
  );
}

function layerName(element: FlyerElement, t: FlyerText, language: "de" | "en"): string {
  if (element.type === "text") {
    const text = plainText(element.paragraphs).trim().replace(/\s+/g, " ");
    return text
      ? language === "en"
        ? `“${text.slice(0, 32)}${text.length > 32 ? "…" : ""}”`
        : `„${text.slice(0, 32)}${text.length > 32 ? "…" : ""}“`
      : t("Leeres Textfeld");
  }
  if (element.type === "image") return element.alt ? t("Bild: {name}", { name: element.alt.slice(0, 28) }) : t("Bild");
  if (element.type === "icon") {
    const icon = flyerIcon(element.icon);
    return t("Symbol: {name}", { name: (language === "en" ? icon?.labelEn : icon?.label) ?? element.icon });
  }
  if (element.type === "graphic") return t("Grafik: {name}", { name: graphicLabel(element.graphic, language) });
  return t(elementLabel(element, language));
}

function shortcutList(mod: string, t: FlyerText): [string, string][] {
  const list: [string, string][] = [
    ["Rückgängig", `${mod} Z`],
    ["Wiederholen", `${mod} ⇧ Z`],
    ["Speichern", `${mod} S`],
    ["PDF laden", `${mod} P`],
    ["Kopieren / Ausschneiden / Einfügen", `${mod} C / X / V`],
    ["Duplizieren", `${mod} D`],
    ["Alles auf der Seite auswählen", `${mod} A`],
    ["Löschen", "Entf"],
    ["Text bearbeiten / Bildausschnitt", "Enter"],
    ["Bearbeiten beenden, Auswahl aufheben", "Esc"],
    ["Verschieben um 1 mm", "← ↑ → ↓"],
    ["Verschieben um 10 mm", "⇧ Pfeil"],
    ["Verschieben um 0,1 mm", "Alt Pfeil"],
    ["Eine Ebene nach vorne / hinten", `${mod} ↑ / ↓`],
    ["Ganz nach vorne / hinten", `${mod} ⇧ ↑ / ↓`],
    ["Sperren / Entsperren", `${mod} L`],
    ["Fett / Kursiv / Unterstrichen", `${mod} B / I / U`],
    ["Mehrfachauswahl", "⇧ Klick"],
    ["Vergrößern / Verkleinern", `${mod} + / −`],
    ["Einpassen", `${mod} 0`],
    ["Tatsächliche Größe", `${mod} 1`],
    ["Diese Übersicht", "?"],
  ];
  return list.map(([label, keys]) => [
    t(label),
    keys.replace("Entf", t("Entf")).replace("Pfeil", t("Pfeil")).replace("Klick", t("Klick")),
  ]);
}
