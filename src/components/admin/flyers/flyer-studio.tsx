"use client";

// Flyer Studio area: the list of flyers and the dialog for new ones. Loaded on demand by flyer-studio-loader.tsx, so a
// CMS without the module never downloads this code; the editor and the PDF export load only when a flyer is opened.

import {
  lazy,
  Suspense,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { Copy, FilePlus2, MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button, Field, Input, LoaderCircle, Modal, Notice, api, errorMessage, formatDate } from "../admin-ui";
import { FlyerFonts, PanelView } from "./element-view";
import { TemplateGallery, matchesFilter } from "./template-gallery";
import { FlyerBrandContext, type FlyerBrand } from "./brand-context";
import { naturalSize, usableImages } from "./image-picker";
import { useFlyerText } from "./i18n";
import { officeFromConfig, siteSwatches, type FlyerLanguage } from "@/lib/flyers/brand";
import { siteFonts } from "@/lib/flyers/fonts";
import { FLYER_TYPES, formatInfo, panelsFor, sizeLabel, type FlyerType, type Orientation } from "@/lib/flyers/formats";
import { blankDocument, type FlyerDocument, type FlyerProject, type FlyerSummary } from "@/lib/flyers/schema";
import {
  FLYER_TEMPLATES,
  buildTemplate,
  templateImages,
  type FlyerTemplate,
  type TemplateImage,
} from "@/lib/flyers/templates";
import type { MediaAsset, SiteConfig } from "@/lib/types";
import styles from "./flyers.module.css";

const FlyerEditor = lazy(() => import("./flyer-editor"));
const OPEN_KEY = "ws-flyer-open";

export interface FlyerStudioProps {
  /** The saved draft's site settings: brand, contact details and languages. */
  config: SiteConfig;
  /** Published address from the settings, for QR codes and the web address in templates. */
  siteUrl: string;
  media: MediaAsset[];
  onMediaUploaded: (asset: MediaAsset) => void;
  toast: (text: string, error?: boolean) => void;
  /** Quick search "Neuen Flyer gestalten" opens the template choice right away. */
  createRequest?: string;
}

export default function FlyerStudio({
  config,
  siteUrl,
  media,
  onMediaUploaded,
  toast,
  createRequest,
}: FlyerStudioProps) {
  const { t, language: adminLanguage } = useFlyerText();
  const [flyers, setFlyers] = useState<FlyerSummary[] | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [renaming, setRenaming] = useState<FlyerSummary | null>(null);
  const [deleting, setDeleting] = useState<FlyerSummary | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  useEffect(() => {
    if (createRequest) setCreating(true);
  }, [createRequest]);

  // The logo's pixel size for templates and the "Logo" tool: from the media library, else read from the file once.
  const logoUrl = config.theme.logo?.url;
  const [logoSize, setLogoSize] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    let active = true;
    setLogoSize(null);
    if (!logoUrl) return;
    const asset = media.find(entry => entry.url === logoUrl);
    if (asset?.width && asset.height) {
      setLogoSize({ width: asset.width, height: asset.height });
      return;
    }
    void naturalSize(logoUrl)
      .then(size => {
        if (active) setLogoSize({ width: size.w, height: size.h });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [logoUrl, media]);
  // Template texts follow the language the website's details are written in: English only with an English copy.
  const websiteLanguage: FlyerLanguage = config.defaultWebsiteLanguage === "en" && config.locales?.en ? "en" : "de";
  const brand: FlyerBrand = useMemo(() => {
    const office = officeFromConfig(config, { language: websiteLanguage, siteUrl, logo: logoSize });
    return { office, palette: office.palette, swatches: siteSwatches(config), siteFonts: siteFonts(config.theme) };
  }, [config, websiteLanguage, siteUrl, logoSize]);

  async function load() {
    try {
      setFlyers((await api<{ flyers: FlyerSummary[] }>("/api/admin/flyers")).flyers);
      setError("");
    } catch (problem) {
      setError(errorMessage(problem, t));
    }
  }
  useEffect(() => {
    void load();
    try {
      const stored = sessionStorage.getItem(OPEN_KEY);
      if (stored) setOpenId(stored);
    } catch {
      /* storage blocked */
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    try {
      if (openId) sessionStorage.setItem(OPEN_KEY, openId);
      else sessionStorage.removeItem(OPEN_KEY);
    } catch {
      /* storage blocked */
    }
  }, [openId]);
  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (!(event.target as HTMLElement).closest("[data-card-menu]")) setMenu(null);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenu(null);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, [menu]);

  async function duplicate(flyer: FlyerSummary) {
    setMenu(null);
    try {
      const { flyer: copy } = await api<{ flyer: FlyerSummary }>("/api/admin/flyers/duplicate", {
        method: "POST",
        body: JSON.stringify({ id: flyer.id, copyLabel: t("Kopie") }),
      });
      setFlyers(current => (current ? [copy, ...current] : [copy]));
      toast(t("„{name}“ wurde angelegt.", { name: copy.name }));
    } catch (problem) {
      toast(errorMessage(problem, t), true);
    }
  }

  if (openId)
    return (
      <FlyerBrandContext.Provider value={brand}>
        <div className={styles.root} data-flyer-editor="">
          <FlyerFonts />
          <Suspense
            fallback={
              <div className={styles.loading} role="status">
                <LoaderCircle className="cms-spin" size={20} aria-hidden="true" />
                {t("Editor wird geladen …")}
              </div>
            }
          >
            <FlyerEditor
              id={openId}
              media={media}
              onMediaUploaded={onMediaUploaded}
              toast={toast}
              onClose={() => {
                setOpenId(null);
                void load();
              }}
            />
          </Suspense>
        </div>
      </FlyerBrandContext.Provider>
    );

  return (
    <FlyerBrandContext.Provider value={brand}>
      <div className={styles.root} data-flyer-studio="">
        <FlyerFonts />
        <div className={styles.listPage}>
          <header className={styles.listHeader}>
            <div style={{ flex: 1, minWidth: 220 }}>
              <h1>Flyer Studio</h1>
              <p>
                {t(
                  "Flyer, Falzflyer und Aushänge gestalten und als PDF für den eigenen Drucker oder die Druckerei laden. Farben, Schriften, Logo und Kontaktdaten kommen aus der Website.",
                )}
              </p>
            </div>
            <Button variant="primary" data-help="flyer-new" onClick={() => setCreating(true)}>
              <FilePlus2 size={16} aria-hidden="true" />
              {t("Neuer Flyer")}
            </Button>
          </header>
          {error && (
            <Notice tone="error">
              {error} <Button onClick={() => void load()}>{t("Erneut laden")}</Button>
            </Notice>
          )}
          {!flyers && !error && (
            <p className={styles.loading} role="status">
              <LoaderCircle className="cms-spin" size={20} aria-hidden="true" />
              {t("Flyer werden geladen …")}
            </p>
          )}
          {flyers && !flyers.length && (
            <section className={styles.empty}>
              <h2>{t("Noch keine Flyer")}</h2>
              <p>
                {t(
                  "Beginnen Sie mit einer Vorlage, zum Beispiel einem Unternehmensprofil als Wickelfalz oder einem Aushang mit den Öffnungszeiten, oder mit einem leeren Format.",
                )}
              </p>
              <Button variant="primary" onClick={() => setCreating(true)}>
                <FilePlus2 size={16} aria-hidden="true" />
                {t("Ersten Flyer anlegen")}
              </Button>
            </section>
          )}
          {flyers && flyers.length > 0 && (
            <ul className={styles.grid} style={{ listStyle: "none", margin: 0, padding: 0 }}>
              {flyers.map(flyer => (
                <li key={flyer.id} className={styles.card}>
                  <button
                    type="button"
                    className={styles.cardOpen}
                    onClick={() => setOpenId(flyer.id)}
                    data-open-flyer={flyer.name}
                  >
                    <span className={styles.srOnly}>{t("{name} öffnen", { name: flyer.name })}</span>
                    <div className={styles.cardStage}>
                      <Cover summary={flyer} height={168} />
                    </div>
                  </button>
                  <div className={styles.cardBody}>
                    <div className={styles.cardText}>
                      <h2>{flyer.name}</h2>
                      <p className={styles.cardMeta}>
                        {t(formatInfo[flyer.type].label)} ·{" "}
                        {t(sizeLabel(flyer.type, flyer.orientation, adminLanguage === "en" ? "en-GB" : "de-DE"))}
                      </p>
                      <p className={styles.cardMeta}>
                        {t("Geändert {date} von {name}", {
                          date: formatDate(flyer.updatedAt, true, adminLanguage),
                          name: flyer.updatedByName,
                        })}
                      </p>
                    </div>
                    <div data-card-menu style={{ position: "relative" }}>
                      <button
                        type="button"
                        className={`${styles.tool} ${styles.iconTool}`}
                        aria-label={t("Aktionen für {name}", { name: flyer.name })}
                        aria-haspopup="menu"
                        aria-expanded={menu === flyer.id}
                        onClick={() => setMenu(menu === flyer.id ? null : flyer.id)}
                      >
                        <MoreHorizontal size={18} />
                      </button>
                      {menu === flyer.id && (
                        <div
                          className={styles.menu}
                          role="menu"
                          style={{ right: 0, bottom: "calc(100% + 4px)" }}
                          onKeyDown={event => menuKeys(event, () => setMenu(null))}
                        >
                          <button
                            type="button"
                            role="menuitem"
                            autoFocus
                            onClick={() => {
                              setMenu(null);
                              setOpenId(flyer.id);
                            }}
                          >
                            <Pencil size={16} aria-hidden="true" />
                            {t("Öffnen")}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                              setMenu(null);
                              setRenaming(flyer);
                            }}
                          >
                            <Pencil size={16} aria-hidden="true" />
                            {t("Umbenennen")}
                          </button>
                          <button type="button" role="menuitem" onClick={() => void duplicate(flyer)}>
                            <Copy size={16} aria-hidden="true" />
                            {t("Duplizieren")}
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            data-danger
                            onClick={() => {
                              setMenu(null);
                              setDeleting(flyer);
                            }}
                          >
                            <Trash2 size={16} aria-hidden="true" />
                            {t("Löschen …")}
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        {creating && (
          <NewFlyerDialog
            config={config}
            siteUrl={siteUrl}
            logo={logoSize}
            media={media}
            websiteLanguage={websiteLanguage}
            onClose={() => setCreating(false)}
            onCreated={flyer => {
              setCreating(false);
              setOpenId(flyer.id);
            }}
          />
        )}
        {renaming && (
          <RenameDialog
            flyer={renaming}
            onClose={() => setRenaming(null)}
            onDone={next => {
              setRenaming(null);
              setFlyers(current => current?.map(entry => (entry.id === next.id ? next : entry)) ?? null);
              toast(t("Der Name wurde geändert."));
            }}
          />
        )}
        {deleting && (
          <DeleteDialog
            flyer={deleting}
            onClose={() => setDeleting(null)}
            onDone={() => {
              const name = deleting.name;
              setFlyers(current => current?.filter(entry => entry.id !== deleting.id) ?? null);
              setDeleting(null);
              toast(t("„{name}“ wurde gelöscht.", { name }));
            }}
          />
        )}
      </div>
    </FlyerBrandContext.Provider>
  );
}

function Cover({ summary, height }: { summary: Pick<FlyerSummary, "type" | "orientation" | "cover">; height: number }) {
  const spec = panelsFor(summary.type, summary.orientation)[0];
  const scale = Math.min(height / spec.height, (height * 1.25) / spec.width) / 8;
  return <PanelView panel={summary.cover} width={spec.width} height={spec.height} scale={scale} />;
}

function FormatSketch({ type, orientation }: { type: FlyerType; orientation: Orientation }) {
  const stroke = { fill: "#fff", stroke: "currentColor", strokeWidth: 1.4, strokeLinejoin: "round" as const };
  const fold = { stroke: "currentColor", strokeWidth: 1, strokeDasharray: "3 2.5", opacity: 0.7 };
  const flat = (w: number, h: number, back: boolean) => {
    const x = 60 - w / 2;
    const y = 48 - h / 2;
    return (
      <>
        {back && <rect x={x + 6} y={y - 5} width={w} height={h} rx={1.5} {...stroke} opacity={0.55} />}
        <rect x={x} y={y} width={w} height={h} rx={1.5} {...stroke} />
        <path
          d={`M${x + 7} ${y + 9}h${w * 0.5}M${x + 7} ${y + 15}h${w * 0.7}M${x + 7} ${y + 20}h${w * 0.6}`}
          stroke="currentColor"
          strokeWidth={1.2}
          opacity={0.45}
        />
      </>
    );
  };
  const portrait = orientation === "portrait";
  let content;
  switch (type) {
    case "a4-1":
    case "a4-2":
      content = portrait ? flat(54, 76, type === "a4-2") : flat(76, 54, type === "a4-2");
      break;
    case "a5-1":
    case "a5-2":
      content = portrait ? flat(40, 57, type === "a5-2") : flat(57, 40, type === "a5-2");
      break;
    case "a6-2":
      content = portrait ? flat(30, 42, true) : flat(42, 30, true);
      break;
    case "dl-2":
      content = portrait ? flat(27, 58, true) : flat(58, 27, true);
      break;
    case "wickelfalz":
      content = (
        <>
          <path d="M24 22 L54 18 L54 78 L24 74 Z" {...stroke} />
          <path d="M54 18 L84 22 L84 74 L54 78 Z" {...stroke} />
          <path d="M84 22 L100 30 L100 70 L84 74 Z" {...stroke} opacity={0.8} />
          <line x1={54} y1={18} x2={54} y2={78} {...fold} />
          <line x1={84} y1={22} x2={84} y2={74} {...fold} />
        </>
      );
      break;
    case "zickzack":
      content = (
        <>
          <path d="M22 24 L48 18 L48 76 L22 82 Z" {...stroke} />
          <path d="M48 18 L74 24 L74 82 L48 76 Z" {...stroke} />
          <path d="M74 24 L100 18 L100 76 L74 82 Z" {...stroke} />
          <line x1={48} y1={18} x2={48} y2={76} {...fold} />
          <line x1={74} y1={24} x2={74} y2={82} {...fold} />
        </>
      );
      break;
    case "klappkarte":
      content = (
        <>
          <path d="M28 20 L60 26 L60 82 L28 76 Z" {...stroke} />
          <path d="M60 26 L94 20 L94 76 L60 82 Z" {...stroke} />
          <line x1={60} y1={26} x2={60} y2={82} {...fold} />
        </>
      );
      break;
  }
  return (
    <svg className={styles.sketch} viewBox="0 0 120 96" aria-hidden="true">
      {content}
    </svg>
  );
}

function NewFlyerDialog({
  config,
  siteUrl,
  logo,
  media,
  websiteLanguage,
  onClose,
  onCreated,
}: {
  config: SiteConfig;
  siteUrl: string;
  logo: { width: number; height: number } | null;
  media: MediaAsset[];
  websiteLanguage: FlyerLanguage;
  onClose: () => void;
  onCreated: (flyer: FlyerProject) => void;
}) {
  const { t, locale } = useFlyerText();
  const [tab, setTab] = useState<"templates" | "blank">("templates");
  const [template, setTemplate] = useState<FlyerTemplate>(FLYER_TEMPLATES[0]);
  const [filter, setFilter] = useState("alle");
  const [type, setType] = useState<FlyerType>("a4-1");
  const [orientation, setOrientation] = useState<Orientation>("portrait");
  const [language, setLanguage] = useState<FlyerLanguage>(websiteLanguage);
  const [name, setName] = useState("");
  const [touched, setTouched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const office = useMemo(
    () => officeFromConfig(config, { language, siteUrl, logo }),
    [config, language, siteUrl, logo],
  );
  const images: TemplateImage[] = useMemo(
    () => templateImages(usableImages(media), config.theme.logo?.url),
    [media, config.theme.logo?.url],
  );
  const previews = useMemo(
    () => Object.fromEntries(FLYER_TEMPLATES.map(entry => [entry.id, buildTemplate(entry, { office, images })])),
    [office, images],
  );
  const nameRef = useRef(name);
  nameRef.current = name;
  const orientable = formatInfo[type].orientable;
  const templateName = (entry: FlyerTemplate) => (language === "en" ? entry.nameEn : entry.name);

  useEffect(() => {
    if (touched) return;
    setName(
      tab === "templates"
        ? templateName(template)
        : `${t(formatInfo[type].label)} ${new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date())}`,
    );
  }, [tab, template, type, touched, language]); // eslint-disable-line react-hooks/exhaustive-deps

  async function create() {
    setBusy(true);
    setError("");
    try {
      const doc: FlyerDocument =
        tab === "templates"
          ? buildTemplate(template, { office, images })
          : blankDocument(type, orientable ? orientation : "portrait");
      const { flyer } = await api<{ flyer: FlyerProject }>("/api/admin/flyers", {
        method: "POST",
        body: JSON.stringify({
          name: nameRef.current.trim() || t("Neuer Flyer"),
          doc,
          ...(tab === "templates" ? { templateId: template.id, language } : {}),
        }),
      });
      onCreated(flyer);
    } catch (problem) {
      setError(errorMessage(problem, t));
      setBusy(false);
    }
  }

  return (
    <Modal
      title={t("Neuer Flyer")}
      description={t(
        "Mit einer Vorlage beginnen oder ein leeres Format wählen. Das Format lässt sich später nicht mehr ändern.",
      )}
      onClose={onClose}
      wide
      busy={busy}
      help="flyer-new-dialog"
      footer={
        <>
          <Button onClick={onClose} disabled={busy}>
            {t("Abbrechen")}
          </Button>
          <Button variant="primary" busy={busy} data-help="flyer-create" onClick={() => void create()}>
            {t("Anlegen und öffnen")}
          </Button>
        </>
      }
    >
      <div className={styles.dialogBar}>
        <div className={styles.tabs} role="tablist" aria-label={t("Ausgangspunkt")}>
          <button type="button" role="tab" aria-selected={tab === "templates"} onClick={() => setTab("templates")}>
            {t("Aus Vorlage")}
          </button>
          <button type="button" role="tab" aria-selected={tab === "blank"} onClick={() => setTab("blank")}>
            {t("Leeres Format")}
          </button>
        </div>
        {tab === "templates" && (
          <div className={styles.field}>
            <span id="flyer-language" className={styles.srOnly}>
              {t("Sprache der Vorlagentexte")}
            </span>
            <div className={styles.segmented} role="radiogroup" aria-labelledby="flyer-language">
              <button
                type="button"
                role="radio"
                aria-checked={language === "de"}
                lang="de"
                title="Deutsch"
                data-template-language="de"
                onClick={() => setLanguage("de")}
              >
                {t("Texte DE")}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={language === "en"}
                lang="en"
                title="English"
                data-template-language="en"
                onClick={() => setLanguage("en")}
              >
                {t("Texte EN")}
              </button>
            </div>
          </div>
        )}
      </div>
      {tab === "templates" ? (
        <>
          <p className={styles.hint} style={{ margin: "0 0 12px" }}>
            {images.length
              ? t(
                  "Name, Kontakt, Öffnungszeiten, Logo, Farben und Schriften kommen aus der Website, Fotos aus der Medienbibliothek. Alles bleibt im Editor änderbar.",
                )
              : t(
                  "Name, Kontakt, Öffnungszeiten, Logo, Farben und Schriften kommen aus der Website. Bildflächen zeigen Farbflächen, bis Sie Fotos in die Medienbibliothek laden.",
                )}
          </p>
          <TemplateGallery
            templates={FLYER_TEMPLATES}
            previews={previews}
            selected={template.id}
            filter={filter}
            onSelect={setTemplate}
            onFilter={next => {
              setFilter(next);
              if (!matchesFilter(next, template.type))
                setTemplate(FLYER_TEMPLATES.find(entry => matchesFilter(next, entry.type)) ?? template);
            }}
          />
        </>
      ) : (
        <>
          <div className={styles.choiceGrid} role="radiogroup" aria-label={t("Format")}>
            {FLYER_TYPES.map(entry => (
              <button
                key={entry}
                type="button"
                role="radio"
                aria-checked={type === entry}
                className={styles.choice}
                onClick={() => setType(entry)}
              >
                <span className={styles.choiceStage}>
                  <FormatSketch type={entry} orientation={formatInfo[entry].orientable ? orientation : "portrait"} />
                </span>
                <strong>{t(formatInfo[entry].label)}</strong>
                <span>
                  {t(formatInfo[entry].description)}
                  <br />
                  {t(sizeLabel(entry, formatInfo[entry].orientable ? orientation : "portrait", locale))}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      <div className={styles.formRow}>
        <Field label={t("Name des Flyers")}>
          <Input
            value={name}
            maxLength={120}
            onChange={event => {
              setTouched(true);
              setName(event.target.value);
            }}
          />
        </Field>
        {tab === "blank" && orientable && (
          <div className={styles.field}>
            <span id="flyer-orientation">{t("Seitenausrichtung")}</span>
            <div className={styles.segmented} role="radiogroup" aria-labelledby="flyer-orientation">
              <button
                type="button"
                role="radio"
                aria-checked={orientation === "portrait"}
                onClick={() => setOrientation("portrait")}
              >
                {t("Hochformat")}
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={orientation === "landscape"}
                onClick={() => setOrientation("landscape")}
              >
                {t("Querformat")}
              </button>
            </div>
          </div>
        )}
      </div>
      {error && <Notice tone="error">{error}</Notice>}
    </Modal>
  );
}

/**
 * Keyboard for the card menu: the arrow keys, Home and End move through the
 * entries, Escape closes the menu and hands the focus back to its button.
 */
function menuKeys(event: ReactKeyboardEvent<HTMLElement>, close: () => void) {
  const menu = event.currentTarget;
  if (event.key === "Escape") {
    menu.parentElement?.querySelector<HTMLElement>('[aria-haspopup="menu"]')?.focus({ preventScroll: true });
    close();
    return;
  }
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const entries = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')];
  if (!entries.length) return;
  const at = entries.indexOf(document.activeElement as HTMLElement);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? entries.length - 1
        : (at + (event.key === "ArrowDown" ? 1 : -1) + entries.length) % entries.length;
  event.preventDefault();
  entries[next].focus();
}

/**
 * A dialog opens after React has applied `autoFocus`, and then hands the focus
 * to its close button. The field asks for the caret again once it is open.
 */
function useDialogField(select = false) {
  const id = useId();
  useEffect(() => {
    const field = document.getElementById(id) as HTMLInputElement | null;
    field?.focus({ preventScroll: true });
    if (select) field?.select();
  }, [id, select]);
  return id;
}

function RenameDialog({
  flyer,
  onClose,
  onDone,
}: {
  flyer: FlyerSummary;
  onClose: () => void;
  onDone: (flyer: FlyerSummary) => void;
}) {
  const { t } = useFlyerText();
  const [name, setName] = useState(flyer.name);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const field = useDialogField(true);
  async function save() {
    setBusy(true);
    try {
      onDone(
        (
          await api<{ flyer: FlyerSummary }>("/api/admin/flyers", {
            method: "PATCH",
            body: JSON.stringify({ id: flyer.id, name }),
          })
        ).flyer,
      );
    } catch (problem) {
      setError(errorMessage(problem, t));
      setBusy(false);
    }
  }
  return (
    <Modal
      title={t("Flyer umbenennen")}
      onClose={onClose}
      busy={busy}
      dirty={name !== flyer.name}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="primary" busy={busy} onClick={() => void save()}>
            {t("Umbenennen")}
          </Button>
        </>
      }
    >
      <form
        onSubmit={event => {
          event.preventDefault();
          void save();
        }}
      >
        <Field label={t("Name")}>
          <Input id={field} value={name} maxLength={120} autoFocus onChange={event => setName(event.target.value)} />
        </Field>
      </form>
      {error && <Notice tone="error">{error}</Notice>}
    </Modal>
  );
}

function DeleteDialog({ flyer, onClose, onDone }: { flyer: FlyerSummary; onClose: () => void; onDone: () => void }) {
  const { t } = useFlyerText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function remove() {
    setBusy(true);
    try {
      await api("/api/admin/flyers", { method: "DELETE", body: JSON.stringify({ id: flyer.id }) });
      onDone();
    } catch (problem) {
      setError(errorMessage(problem, t));
      setBusy(false);
    }
  }
  return (
    <Modal
      title={t("Flyer löschen?")}
      description={t("„{name}“ wird endgültig gelöscht. Bereits heruntergeladene PDF-Dateien bleiben erhalten.", {
        name: flyer.name,
      })}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button onClick={onClose}>{t("Abbrechen")}</Button>
          <Button variant="danger" busy={busy} onClick={() => void remove()}>
            <Trash2 size={16} aria-hidden="true" />
            {t("Endgültig löschen")}
          </Button>
        </>
      }
    >
      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : (
        <p className={styles.hint}>{t("Diese Aktion lässt sich nicht rückgängig machen.")}</p>
      )}
    </Modal>
  );
}
