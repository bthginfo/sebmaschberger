"use client";

import { DraftAddressInput } from "./draft-address-input";
import { CollectionManager } from "./collection-manager";
import { moveCollectionItem } from "@/lib/collection-editing";
import { RestaurantMenuFields } from "./restaurant-menu-fields";
import { HospitalityLibraryContext } from "./section-library-dialog";
import { AppearanceFields } from "./appearance-fields";
import { useAdminLanguage } from "./admin-language";
import { SocialSectionHelp, SocialItemFields } from "./social-source-help";
import { ShopSectionFields, ShopProductField } from "./shop-section-fields";
import { LinkPicker } from "./link-picker";

import { useContext, useEffect, useRef, useState } from "react";
import { TEMPLATE_CONTENT_ID, type RouteTemplateKey } from "@/lib/route-template-keys";
import type {
  CommerceProduct,
  ContentItem,
  MediaAsset,
  Scroll3dChapterDesign,
  Section,
  SectionContent,
  SectionDesign,
} from "@/lib/types";
import {
  ArrowDown,
  ArrowUp,
  Button,
  ChevronDown,
  Copy,
  EyeOff,
  Field,
  IconButton,
  Input,
  Pencil,
  Plus,
  Select,
  Textarea,
  Toggle,
  Trash2,
  clone,
  newId,
} from "./admin-ui";
import { ImageEditor, MediaPicker, type MediaActions } from "./media-manager";
import { IconPickerField } from "./icon-picker";
import { StringListEditor } from "./string-list-editor";
import { sectionCapabilities } from "./section-capabilities";
import { focusSectionText } from "./canvas-editor-tools";
import { engagementPhotoValue } from "@/lib/creator/engagement";
import { motionStoryModelUrl } from "@/lib/motion-story";
import { JOURNEY_MODES, journeyMode } from "@/lib/creator/journey";

import { ColorField } from "./color-field";
export { ColorField } from "./color-field";
import { CREATOR_HERO_PRESETS, CREATOR_PLATFORMS } from "@/lib/creator/types";
import { CREATOR_REMIX_MODULES } from "@/lib/types";
import { remixModuleLabels } from "@/lib/creator/remix";
import { SectionColorEditor } from "./theme-editor";
import { CreatorToolFields } from "./creator-tool-fields";
import { SectionCopyFields } from "./section-copy-fields";

type InspectorProps = {
  settingsRequest?: { tab: "content" | "design"; itemId?: string };
  usedAnchors?: string[];
  templateSlot?: RouteTemplateKey;
  products?: CommerceProduct[];
  clubEnabled?: boolean;
  section: Section;
  onChange: (section: Section) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  media: MediaAsset[];
  onUpload: MediaActions["onUpload"];
  selectedItemId?: string;
  onFocusText?: (itemId?: string) => void;
  /** Why the website leaves this section out (sectionHiddenReason in src/lib/blog.ts): the inspector says so first. */
  hiddenReason?: string;
  onOpenPosts?: () => void;
};

function ChapterMotionFields({ item, onChange }: { item: ContentItem; onChange: (item: ContentItem) => void }) {
  const { t } = useAdminLanguage();
  const chapter = item.scroll3d;
  function change<K extends keyof NonNullable<ContentItem["scroll3d"]>>(
    key: K,
    value: NonNullable<ContentItem["scroll3d"]>[K],
  ) {
    onChange({ ...item, scroll3d: { ...chapter, [key]: value } });
  }
  return (
    <details className="cms-details">
      <summary>{t("Kapitelgestaltung")}</summary>
      <Field label={t("Startpunkt im Modell (%)")} hint={t("Leer lassen, um die Kapitel automatisch zu verteilen.")}>
        <Input
          type="number"
          min={1}
          max={99}
          step={1}
          value={chapter?.start ?? ""}
          onChange={event => {
            const value = event.target.valueAsNumber;
            if (Number.isInteger(value) && value >= 1 && value <= 99) change("start", value);
            else if (event.target.value === "") change("start", undefined);
          }}
        />
      </Field>
      <Field label={t("Komposition")}>
        <Select
          value={chapter?.layout ?? ""}
          onChange={event => change("layout", (event.target.value || undefined) as Scroll3dChapterDesign["layout"])}
        >
          <option value="">{t("Wie im Einstieg")}</option>
          <option value="art-left">{t("3D links")}</option>
          <option value="art-right">{t("3D rechts")}</option>
          <option value="focus">{t("3D im Zentrum")}</option>
        </Select>
      </Field>
      <ColorField
        label={t("Kapitelhintergrund")}
        value={chapter?.background}
        optional
        onChange={value => change("background", value)}
      />
      <ColorField
        label={t("Kapiteltextfarbe")}
        value={chapter?.textColor}
        optional
        onChange={value => change("textColor", value)}
      />
    </details>
  );
}

function ItemFields({
  managed = false,
  item,
  index,
  onChange,
  onDelete,
  onDuplicate,
  onMove,
  canUp,
  canDown,
  media,
  onUpload,
  active,
  supportsImage,
  supportsIcon,
  supportsTool,
  toolTemplates,
  onFocusText,
  socialExample = false,
  shopExample = false,
  motionStory = false,
  scroll3d = false,
  projectIndex = false,
  topicSearch = false,
  affiliateLinks = false,
  coachingComparison = false,
  products = [],
}: {
  managed?: boolean;
  projectIndex?: boolean;
  topicSearch?: boolean;
  affiliateLinks?: boolean;
  coachingComparison?: boolean;
  motionStory?: boolean;
  scroll3d?: boolean;
  socialExample?: boolean;
  shopExample?: boolean;
  products?: CommerceProduct[];
  item: ContentItem;
  index: number;
  onChange: (item: ContentItem) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onMove: (direction: number) => void;
  canUp: boolean;
  canDown: boolean;
  media: MediaAsset[];
  onUpload: MediaActions["onUpload"];
  active?: boolean;
  supportsImage: boolean;
  supportsIcon: boolean;
  supportsTool?: boolean;
  toolTemplates?: ContentItem[];
  onFocusText: () => void;
}) {
  const { t: adminText } = useAdminLanguage();
  const [open, setOpen] = useState(Boolean(active));
  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);
  return (
    <div className={`cms-repeater-item ${active ? "cms-repeater-item--selected" : ""}`}>
      {!managed && (
        <div className="cms-repeater-heading">
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="cms-item-index">{index + 1}</span>
            <span>{item.title || `${motionStory ? "Szene" : "Eintrag"} ${index + 1}`}</span>
            <ChevronDown size={15} className={open ? "cms-rotate" : ""} />
          </button>
          <div>
            <IconButton label={adminText("Eintrag nach oben verschieben")} disabled={!canUp} onClick={() => onMove(-1)}>
              <ArrowUp size={14} />
            </IconButton>
            <IconButton
              label={adminText("Eintrag nach unten verschieben")}
              disabled={!canDown}
              onClick={() => onMove(1)}
            >
              <ArrowDown size={14} />
            </IconButton>
          </div>
        </div>
      )}
      {(open || managed) && (
        <div className="cms-repeater-content">
          <Button className="cms-inspector-canvas-link" variant="quiet" onClick={onFocusText}>
            <Pencil size={15} />
            {adminText("Text auf der Seite bearbeiten")}
          </Button>
          <div className="cms-collection-core-fields">
            <Field label={adminText("Überschrift")}>
              <Input
                data-collection-title
                value={item.title}
                onChange={event => onChange({ ...item, title: event.target.value })}
              />
            </Field>
            <Field label={adminText("Beschreibung")}>
              <Textarea
                value={item.text}
                rows={4}
                onChange={event => onChange({ ...item, text: event.target.value })}
              />
            </Field>
          </div>
          {scroll3d && <ChapterMotionFields item={item} onChange={onChange} />}
          {supportsTool && !item.tags?.includes("ui") && (
            <CreatorToolFields item={item} templates={toolTemplates} onChange={onChange} />
          )}
          {!socialExample && (supportsIcon || item.icon) && (
            <IconPickerField value={item.icon} onChange={icon => onChange({ ...item, icon: icon || "none" })} />
          )}
          {(supportsImage || item.image) && (
            <ImageEditor
              value={item.image}
              onChange={image => onChange({ ...item, image })}
              media={media}
              onUpload={onUpload}
              label={
                coachingComparison
                  ? adminText("Vorher-Bild")
                  : motionStory
                    ? adminText("Szenenbild")
                    : adminText("Bild des Eintrags")
              }
            />
          )}
          {coachingComparison && (
            <ImageEditor
              value={item.poster}
              onChange={poster => onChange({ ...item, poster })}
              media={media}
              onUpload={onUpload}
              label={adminText("Nachher-Bild")}
            />
          )}
          {!motionStory && (
            <>
              {socialExample ? (
                <SocialItemFields item={item} onChange={onChange} />
              ) : (
                (item.platform || item.placeholder !== undefined) && (
                  <>
                    <Field label={adminText("Plattform")}>
                      <Select
                        value={item.platform || "youtube"}
                        onChange={e => onChange({ ...item, platform: e.target.value as ContentItem["platform"] })}
                      >
                        {CREATOR_PLATFORMS.map(p => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label={adminText("Eigenes Video / Audio")}>
                      <Input
                        value={item.mediaUrl || ""}
                        onChange={e => onChange({ ...item, mediaUrl: e.target.value })}
                      />
                    </Field>
                    <Field label={adminText("Medienformat")}>
                      <Select
                        value={item.format || "photo"}
                        onChange={e => onChange({ ...item, format: e.target.value as ContentItem["format"] })}
                      >
                        {["photo", "carousel", "reel", "video", "live", "audio", "community"].map(p => (
                          <option key={p} value={p}>
                            {p}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Toggle
                      label={adminText("Als Platzhalter kennzeichnen")}
                      checked={Boolean(item.placeholder)}
                      onChange={placeholder => onChange({ ...item, placeholder })}
                    />
                  </>
                )
              )}
              {(shopExample || item.productId !== undefined) && (
                <ShopProductField
                  value={item.productId ?? ""}
                  products={products}
                  onChange={productId => onChange({ ...item, productId })}
                />
              )}
              {item.tags?.includes("journey") && (
                <Field label={adminText("Art dieses Content-Wegs")}>
                  <Select
                    value={journeyMode(item)}
                    onChange={event =>
                      onChange({
                        ...item,
                        tags: [
                          ...(item.tags || []).filter(tag => !(JOURNEY_MODES as readonly string[]).includes(tag)),
                          event.target.value,
                        ],
                      })
                    }
                  >
                    <option value="event">{adminText("Live und Anmeldung")}</option>
                    <option value="shop">{adminText("Produkte und Shop")}</option>
                    <option value="kit">{adminText("Media-Kit und Anfrage")}</option>
                  </Select>
                </Field>
              )}
              {item.remixModule !== undefined && (
                <Field
                  label={adminText("Baustein dieser Vorschau")}
                  hint={adminText("Pro Abschnitt jeden Baustein nur einmal verwenden.")}
                >
                  <Select
                    value={item.remixModule}
                    onChange={event =>
                      onChange({ ...item, remixModule: event.target.value as ContentItem["remixModule"] })
                    }
                  >
                    {CREATOR_REMIX_MODULES.map(key => (
                      <option key={key} value={key}>
                        {adminText(remixModuleLabels[key])}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
              {item.remixSelection !== undefined && (
                <div className="cms-inspector-group">
                  <h3>{adminText("Bausteine dieser Beispielauswahl")}</h3>
                  {CREATOR_REMIX_MODULES.map(key => (
                    <Toggle
                      key={key}
                      label={adminText(remixModuleLabels[key])}
                      checked={item.remixSelection!.includes(key)}
                      onChange={checked =>
                        onChange({
                          ...item,
                          remixSelection: checked
                            ? [...item.remixSelection!, key]
                            : item.remixSelection!.filter(value => value !== key),
                        })
                      }
                    />
                  ))}
                </div>
              )}
              {item.lens && (
                <div className="cms-inspector-group">
                  <h3>{adminText("Bildportal")}</h3>
                  {(["x", "y", "radius"] as const).map(key => (
                    <Field
                      key={key}
                      label={`${adminText({ x: "Waagerechte Position", y: "Senkrechte Position", radius: "Größe" }[key])} · ${item.lens![key]} %`}
                    >
                      <input
                        type="range"
                        min={key === "radius" ? 8 : 0}
                        max="100"
                        step="1"
                        value={item.lens![key]}
                        onChange={event =>
                          onChange({ ...item, lens: { ...item.lens!, [key]: Number(event.target.value) } })
                        }
                      />
                    </Field>
                  ))}
                </div>
              )}
              <Field
                label={adminText(projectIndex || topicSearch ? "Kategorie" : "Zusatzzeile")}
                hint={adminText(
                  projectIndex || topicSearch
                    ? "Einträge mit derselben Kategorie erscheinen unter einem Filter."
                    : "Zum Beispiel Berufsbezeichnung, Zeitraum oder Dateiformat.",
                )}
              >
                <Input value={item.meta || ""} onChange={event => onChange({ ...item, meta: event.target.value })} />
              </Field>
              {!socialExample && (
                <>
                  <Field label={adminText("Linkziel")}>
                    <LinkPicker
                      label={adminText("Linkziel für Eintrag {p1}", { p1: String(index + 1) })}
                      value={item.href || ""}
                      onChange={href => onChange({ ...item, href })}
                    />
                  </Field>
                  <AppearanceFields
                    item
                    value={item.appearance}
                    onChange={appearance => onChange({ ...item, appearance })}
                  />
                </>
              )}
              {(!socialExample || item.platform === "discord") && (
                <>
                  <Field label={adminText("Beschriftung des Links")}>
                    <Input
                      value={item.label || ""}
                      onChange={event => onChange({ ...item, label: event.target.value })}
                    />
                  </Field>
                </>
              )}
              {!socialExample && (
                <>
                  <Field label={adminText("E-Mail-Adresse")}>
                    <Input
                      type="email"
                      value={item.email || ""}
                      onChange={event => onChange({ ...item, email: event.target.value })}
                    />
                  </Field>
                  <Field label={adminText("Telefonnummer")}>
                    <Input
                      type="tel"
                      value={item.phone || ""}
                      onChange={event => onChange({ ...item, phone: event.target.value })}
                    />
                  </Field>
                </>
              )}
              {affiliateLinks && (
                <Field label={adminText("Partnerkennzeichnung")}>
                  <Select
                    value={
                      item.tags?.find(tag => ["affiliate", "partner-code", "affiliate-example"].includes(tag)) ?? ""
                    }
                    onChange={event =>
                      onChange({
                        ...item,
                        tags: [
                          ...(item.tags ?? []).filter(
                            tag => !["affiliate", "partner-code", "affiliate-example"].includes(tag),
                          ),
                          ...(event.target.value ? [event.target.value] : []),
                        ],
                      })
                    }
                  >
                    <option value="">{adminText("Redaktioneller Link")}</option>
                    <option value="affiliate">{adminText("Werbung · Affiliate-Link")}</option>
                    <option value="partner-code">{adminText("Werbung · Rabattcode")}</option>
                    <option value="affiliate-example">{adminText("Muster-Partnerlink")}</option>
                  </Select>
                </Field>
              )}
              <StringListEditor
                label={adminText(topicSearch ? "Suchbegriffe und Synonyme" : "Schwerpunkte & Schlagwörter")}
                itemLabel="Begriff"
                values={item.tags || []}
                onChange={tags => onChange({ ...item, tags })}
                placeholder={adminText(topicSearch ? "Ein Wort, das Besucher suchen" : "Ein einzelner Begriff")}
              />
              <StringListEditor
                label={adminText("Liste mit weiteren Angaben")}
                itemLabel="Listenpunkt"
                values={item.details || []}
                onChange={details => onChange({ ...item, details })}
                placeholder={adminText("Ein einzelner Listenpunkt")}
              />
            </>
          )}
          {!managed && (
            <div className="cms-repeater-actions">
              <Button onClick={onDuplicate}>
                <Copy size={14} />
                {adminText("Duplizieren")}
              </Button>
              <Button variant="danger" onClick={onDelete}>
                <Trash2 size={14} />
                {adminText("Entfernen")}
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const creatorHeroLabels: Record<(typeof CREATOR_HERO_PRESETS)[number], string> = {
  gaming: "Gaming",
  beauty: "Beauty",
  fitness: "Fitness",
  food: "Essen & Kochen",
  travel: "Reisen",
  fashion: "Mode",
  music: "Musik",
  tech: "Technik",
  lifestyle: "Lifestyle",
  art: "Kunst",
};
export function SectionInspector({
  settingsRequest,
  usedAnchors = [],
  templateSlot,
  products = [],
  clubEnabled,
  section,
  onChange,
  onDuplicate,
  onDelete,
  media,
  onUpload,
  selectedItemId,
  onFocusText,
  hiddenReason,
  onOpenPosts,
}: InspectorProps) {
  const { t: adminText, language } = useAdminLanguage();
  const [tab, setTab] = useState<"content" | "design">("content");
  const capabilities = sectionCapabilities(section.type);
  const items = section.content.items || [];
  const inspectorTabs = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!settingsRequest) return;
    setTab(settingsRequest.tab);
    const frame = requestAnimationFrame(() => {
      const tabs = inspectorTabs.current;
      const chosen = settingsRequest.itemId
        ? tabs?.parentElement?.querySelector<HTMLElement>(
            `[data-collection-entry="${CSS.escape(settingsRequest.itemId)}"] [data-collection-title]`,
          )
        : undefined;
      const focus = chosen || tabs?.querySelector<HTMLButtonElement>(`button[aria-pressed="true"]`);
      focus?.focus({ preventScroll: true });
      focus?.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    return () => cancelAnimationFrame(frame);
  }, [settingsRequest]);
  const liveFixtures = clubEnabled && section.type === "timeline" && section.content.clubFixtures;
  const fixtureText = (de: string, en: string) => (language === "de" ? de : en);
  const blogBody = templateSlot === "blog-post" && section.id === TEMPLATE_CONTENT_ID;
  const shopSlot = templateSlot?.startsWith("shop-");
  const announcement = section.type === "announcement";
  const motionStory = section.type === "motion-story";
  const scroll3d = section.type === "scroll-3d";
  const showcase = section.type === "showcase-hero";
  const hospitality = useContext(HospitalityLibraryContext);
  const sceneText = motionStory && section.design.motionText === true;
  function content<K extends keyof SectionContent>(key: K, value: SectionContent[K]) {
    onChange({ ...section, content: { ...section.content, [key]: value } });
  }
  function design<K extends keyof SectionDesign>(key: K, value: SectionDesign[K]) {
    onChange({ ...section, design: { ...section.design, [key]: value } });
  }
  function moveItem(index: number, direction: number) {
    const next = [...items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    content("items", next);
  }
  function focus(itemId?: string) {
    if (onFocusText) onFocusText(itemId);
    else focusSectionText(document, section.id, itemId);
  }
  function duplicateItem(index: number) {
    const copy = { ...clone(items[index]), id: newId() };
    const next = [...items];
    next.splice(index + 1, 0, copy);
    content("items", next);
  }
  return (
    <>
      <div className="cms-inspector-title">
        <span className="cms-muted">{adminText("Ausgewählter Abschnitt")}</span>
        <h2>{section.name}</h2>
      </div>
      <div
        ref={inspectorTabs}
        className="cms-tabs cms-inspector-tabs"
        role="group"
        aria-label={adminText("Abschnitt bearbeiten")}
      >
        <button type="button" aria-pressed={tab === "content"} onClick={() => setTab("content")}>
          {adminText("Inhalt")}
        </button>
        <button type="button" aria-pressed={tab === "design"} disabled={blogBody} onClick={() => setTab("design")}>
          {adminText("Gestaltung")}
        </button>
      </div>
      <div className="cms-inspector-content">
        {tab === "content" ? (
          templateSlot || announcement ? (
            <>
              {templateSlot === "blog-index" && (
                <>
                  <p className="cms-hint">{adminText("Alle veröffentlichten Beiträge erscheinen hier automatisch.")}</p>
                  <Field label={adminText("Darstellung")}>
                    <Select
                      value={section.type}
                      onChange={event => onChange({ ...section, type: event.target.value as Section["type"] })}
                    >
                      <option value="blog-cards">{adminText("Bildkarten")}</option>
                      <option value="blog-editorial">{adminText("Leitbeitrag und Liste")}</option>
                      <option value="blog-list">{adminText("Kompakte Liste")}</option>
                    </Select>
                  </Field>
                  <Field label={adminText("Überschrift")}>
                    <Input value={section.content.heading} onChange={event => content("heading", event.target.value)} />
                  </Field>
                  <Field label={adminText("Einleitung")}>
                    <Textarea
                      rows={4}
                      value={section.content.text || ""}
                      onChange={event => content("text", event.target.value)}
                    />
                  </Field>
                </>
              )}
              {templateSlot === "blog-post" &&
                (blogBody ? (
                  <p className="cms-hint">
                    {adminText(
                      "Hier erscheinen die Abschnitte des jeweiligen Beitrags. Verschieben Sie diesen Block im Aufbau oder ergänzen Sie eigene Abschnitte davor und danach.",
                    )}
                  </p>
                ) : (
                  <>
                    <p className="cms-hint">
                      {adminText(
                        "Titel, Bild, Datum und Einleitung stammen aus dem jeweiligen Beitrag. Unter „Gestaltung“ legen Sie das gemeinsame Layout fest.",
                      )}
                    </p>
                    <Field
                      label={adminText("Link zur Beitragsübersicht")}
                      hint={adminText("Leer lassen, um den Link auszublenden.")}
                    >
                      <Input
                        value={section.content.primaryLabel ?? "Alle Beiträge"}
                        onChange={event => content("primaryLabel", event.target.value)}
                      />
                    </Field>
                  </>
                ))}
              {shopSlot && (
                <>
                  <p className="cms-hint">
                    {adminText(
                      "Der Shop setzt Titel, Bilder, Preise und Verfügbarkeit automatisch ein. Pflegen Sie die Daten im Bereich „Shop“.",
                    )}
                  </p>
                  <Field
                    label={adminText("Zusätzlicher Text")}
                    hint={adminText("Erscheint auf allen Seiten dieser Vorlage.")}
                  >
                    <Textarea
                      rows={4}
                      value={section.content.text || ""}
                      onChange={event => content("text", event.target.value)}
                    />
                  </Field>
                </>
              )}
              {announcement && (
                <>
                  <Field label={adminText("Überschrift")}>
                    <Input value={section.content.heading} onChange={event => content("heading", event.target.value)} />
                  </Field>
                  <Field label={adminText("Zeitraum oder Zusatzzeile")} hint={adminText("Zum Beispiel 12.–26. August")}>
                    <Input
                      value={section.content.subheading || ""}
                      onChange={event => content("subheading", event.target.value)}
                    />
                  </Field>
                  <Field label={adminText("Ankündigungstext")}>
                    <Textarea
                      rows={4}
                      value={section.content.text || ""}
                      onChange={event => content("text", event.target.value)}
                    />
                  </Field>
                  <details className="cms-details" open={Boolean(section.content.primaryLabel)}>
                    <summary>{adminText("Optionaler Link")}</summary>
                    <Field label={adminText("Beschriftung")}>
                      <Input
                        value={section.content.primaryLabel || ""}
                        onChange={event => content("primaryLabel", event.target.value)}
                      />
                    </Field>
                    <Field label={adminText("Linkziel")}>
                      <LinkPicker
                        allowEmpty
                        label={adminText("Ziel der Ankündigung")}
                        value={section.content.primaryHref || ""}
                        onChange={href => content("primaryHref", href)}
                      />
                    </Field>
                  </details>
                  <Toggle
                    label={adminText("Abschnitt sichtbar")}
                    checked={section.visible}
                    onChange={visible => onChange({ ...section, visible })}
                  />
                </>
              )}
            </>
          ) : (
            <>
              {section.type === "creator-journey" && (
                <p className="cms-hint">
                  {adminText(
                    "Jeder Eintrag ist ein Content-Weg. Titel benennt die Auswahl, Beschreibung erklärt Ihre Leistung, Zusatzzeile ist die Website-Überschrift und die Linkbeschriftung die lokale Beispielaktion. Die weiteren Angaben sowie alle sichtbaren Vorschautexte bleiben direkt bearbeitbar. Der Link des Eintrags führt zur echten Kontaktanfrage.",
                  )}
                </p>
              )}
              {section.type === "creator-remix" && (
                <p className="cms-hint">
                  {adminText(
                    "Die vier Bausteine bestimmen die Live-Vorschau. Weitere Einträge mit einer Beispielauswahl bilden die Start-Mixe. Vorschautexte und Bedienung bearbeiten Sie in den weiteren Angaben als Schlüssel|Text.",
                  )}
                </p>
              )}
              {!section.visible && (
                <div className="cms-inspector-canvas-hint cms-inspector-canvas-hint--hidden" role="note">
                  <EyeOff size={20} strokeWidth={1.5} aria-hidden="true" />
                  <p>
                    {adminText(
                      "Dieser Abschnitt ist ausgeblendet: Die Website zeigt ihn nicht, die Vorschau zeigt ihn blass. Inhalte und Felder bleiben erhalten.",
                    )}
                  </p>
                  <Button onClick={() => onChange({ ...section, visible: true })}>
                    {adminText("Abschnitt einblenden")}
                  </Button>
                </div>
              )}
              {section.visible && hiddenReason && (
                <div className="cms-inspector-canvas-hint cms-inspector-canvas-hint--hidden" role="note">
                  <EyeOff size={20} strokeWidth={1.5} aria-hidden="true" />
                  <p>
                    <strong>
                      {adminText("Nicht auf der Website: {reason}.", { reason: adminText(hiddenReason) })}
                    </strong>{" "}
                    {adminText(
                      "Die Liste erscheint, sobald Beiträge eingeschaltet und veröffentlicht sind. Bis dahin zeigt die Vorschau sie zum Bearbeiten.",
                    )}
                  </p>
                  {onOpenPosts && <Button onClick={onOpenPosts}>{adminText("Beiträge öffnen")}</Button>}
                </div>
              )}
              <div className="cms-inspector-canvas-hint">
                <Pencil size={20} strokeWidth={1.5} />
                <p>
                  {adminText(
                    "Überschriften und Texte bearbeiten Sie direkt auf der Seite. Klicken Sie ein Symbol oder Bild an, um es auszutauschen.",
                  )}
                </p>
                <Button onClick={() => focus()}>{adminText("Text auf der Seite bearbeiten")}</Button>
              </div>
              {section.type === "creator-social" && <SocialSectionHelp />}
              {section.type.startsWith("creator-") && (
                <>
                  {section.type === "creator-shop" && (
                    <ShopSectionFields section={section} products={products} onChange={onChange} />
                  )}
                  {section.type === "creator-social" && (
                    <Field label={adminText("Darstellung")}>
                      <Select
                        value={section.content.caption || "home"}
                        onChange={event => content("caption", event.target.value)}
                      >
                        {[
                          ["home", "Übersicht"],
                          ["videos", "Videoinhalte"],
                          ["live", "Live und Sendeplan"],
                          ["about", "Über den Creator"],
                        ].map(([value, label]) => (
                          <option key={value} value={value}>
                            {label}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                  {section.type === "creator-media-kit" && (
                    <>
                      <Toggle
                        label={adminText("Kooperationsformular anzeigen")}
                        checked={section.content.creatorPartnership === true}
                        onChange={enabled => content("creatorPartnership", enabled)}
                        hint={adminText("Anfragen erscheinen im Postfach unter Kooperation.")}
                      />
                      <Field label={adminText("Darstellung")}>
                        <Select
                          value={section.content.caption || "media-kit"}
                          onChange={e => content("caption", e.target.value)}
                        >
                          {[
                            ["media-kit", "Media Kit"],
                            ["about", "Creator-Profil"],
                            ["statement", "Statement"],
                            ["drop-story", "Produktgeschichte"],
                            ["program", "Programm"],
                            ["community", "Community"],
                            ["chapters", "Kapitel"],
                            ["partnership", "Kooperation"],
                          ].map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </>
                  )}
                  {section.type === "creator-hero" && (
                    <Field label={adminText("Creator-Komposition")}>
                      <Select
                        value={section.design.creatorHero || "gaming"}
                        onChange={e => design("creatorHero", e.target.value as SectionDesign["creatorHero"])}
                      >
                        {CREATOR_HERO_PRESETS.map(p => (
                          <option key={p} value={p}>
                            {adminText(creatorHeroLabels[p])}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  )}
                </>
              )}
              {capabilities.base === "contact" && (
                <details className="cms-details">
                  <summary>{adminText("Formulartexte")}</summary>
                  {(
                    [
                      "nameLabel",
                      "subjectLabel",
                      "messageLabel",
                      "messagePlaceholder",
                      "submitLabel",
                      "successHeading",
                      "successText",
                      "helpText",
                    ] as const
                  ).map(key => (
                    <Field
                      key={key}
                      label={
                        {
                          nameLabel: "Name",
                          subjectLabel: "Anliegen",
                          messageLabel: "Nachricht",
                          messagePlaceholder: "Hinweis im Nachrichtenfeld",
                          submitLabel: "Senden-Schaltfläche",
                          successHeading: "Bestätigung: Überschrift",
                          successText: "Bestätigung: Text",
                          helpText: "Hinweis unter dem Formular",
                        }[key]
                      }
                    >
                      <Input
                        value={section.content.form?.[key] || ""}
                        onChange={e => content("form", { ...section.content.form, [key]: e.target.value })}
                      />
                    </Field>
                  ))}
                </details>
              )}
              <SectionCopyFields section={section} base={capabilities.base} content={content} />
              <Toggle
                label={adminText("Abschnitt sichtbar")}
                checked={section.visible}
                onChange={visible => onChange({ ...section, visible })}
                hint={adminText("Ausgeblendete Abschnitte bleiben als Entwurf erhalten.")}
              />
              {capabilities.restaurantMenu && (
                <RestaurantMenuFields
                  value={section.content.restaurantMenu}
                  menu={hospitality?.restaurantMenu}
                  onChange={value => content("restaurantMenu", value)}
                />
              )}
              {capabilities.reservation && (
                <div className="cms-inspector-group">
                  <Field label={adminText("Darstellung der Reservierung")}>
                    <Select
                      value={section.content.reservation?.layout ?? "card"}
                      onChange={event =>
                        content("reservation", {
                          layout: event.target.value as NonNullable<SectionContent["reservation"]>["layout"],
                        })
                      }
                    >
                      <option value="inline">{adminText("Kompakt")}</option>
                      <option value="card">{adminText("Formularkarte")}</option>
                      <option value="split">{adminText("Mit Bild")}</option>
                    </Select>
                  </Field>
                  <a className="cms-text-link" href="/admin?view=reservations">
                    {adminText("Reservierungsbereich öffnen")}
                  </a>
                </div>
              )}
              {clubEnabled && section.type === "timeline" && (
                <div className="cms-inspector-group">
                  <h3>{fixtureText("Spielplan", "Club fixtures")}</h3>
                  <Field label={fixtureText("Datenquelle", "Data source")}>
                    <Select
                      value={liveFixtures ? liveFixtures.mode : "manual"}
                      onChange={event => {
                        const mode = event.target.value as
                          NonNullable<SectionContent["clubFixtures"]>["mode"] | "manual";
                        content(
                          "clubFixtures",
                          mode === "manual" ? undefined : { mode, limit: mode === "next-home" ? 1 : 6 },
                        );
                      }}
                    >
                      <option value="manual">{fixtureText("Manuelle Einträge", "Manual entries")}</option>
                      <option value="next-home">{fixtureText("Nächstes Heimspiel", "Next home game")}</option>
                      <option value="upcoming">{fixtureText("Kommende Spiele", "Upcoming fixtures")}</option>
                      <option value="results">{fixtureText("Aktuelle Ergebnisse", "Latest results")}</option>
                    </Select>
                  </Field>
                  {liveFixtures && (
                    <p className="cms-hint">
                      {fixtureText(
                        "Verwendet öffentlich markierte Spiele aus der Vereinsverwaltung.",
                        "Uses fixtures marked public in Club management.",
                      )}
                    </p>
                  )}
                  {liveFixtures && liveFixtures.mode !== "next-home" && (
                    <Field label={fixtureText("Maximale Anzahl", "Maximum entries")}>
                      <Input
                        type="number"
                        min={1}
                        max={12}
                        value={liveFixtures.limit}
                        onChange={event => {
                          const limit = Number(event.target.value);
                          if (Number.isInteger(limit) && limit >= 1 && limit <= 12)
                            content("clubFixtures", { ...liveFixtures, limit });
                        }}
                      />
                    </Field>
                  )}
                </div>
              )}
              {section.type === "project-index" && (
                <p className="cms-hint">
                  {adminText("Das erste Projekt mit Bild wird hervorgehoben, wenn alle Projekte angezeigt werden.")}
                </p>
              )}
              {showcase && (
                <Field label={adminText("Bildunterschrift")} hint={adminText("Optionaler Text unter dem großen Bild.")}>
                  <Input
                    value={section.content.caption || ""}
                    onChange={event => content("caption", event.target.value)}
                  />
                </Field>
              )}
              {showcase && (
                <Toggle
                  label={adminText("Erreichbarkeit im Bild zeigen")}
                  checked={section.content.liveStatus === true}
                  onChange={enabled => content("liveStatus", enabled)}
                  hint={adminText(
                    "Zeigt die Öffnungszeiten aus den Einstellungen. Mit Uhrzeiten erscheint im Browser, ob gerade geöffnet ist.",
                  )}
                />
              )}
              {(capabilities.image || section.content.image) && (
                <ImageEditor
                  label={
                    scroll3d
                      ? adminText("Standbild der 3D-Szene")
                      : motionStory
                        ? section.design.motionEffect === "studio"
                          ? adminText("Standbild der 3D-Szene")
                          : section.design.motionEffect
                            ? adminText("Freigestelltes Hauptmotiv")
                            : adminText("Startmotiv")
                        : undefined
                  }
                  value={section.content.image}
                  onChange={image => content("image", image)}
                  media={media}
                  onUpload={onUpload}
                />
              )}
              {motionStory && (
                <Field label={adminText("Art der Animation")}>
                  <Select
                    value={section.design.motionEffect || ""}
                    onChange={event => {
                      const value = event.target.value;
                      design(
                        "motionEffect",
                        value === "studio" || value === "glaze" || value === "assembly" ? value : undefined,
                      );
                    }}
                  >
                    {!section.design.motionEffect && <option value="">{adminText("Gespeicherter Bildablauf")}</option>}
                    <option value="studio">{adminText("3D-Szene")}</option>
                    <option value="glaze">{adminText("Material verwandeln")}</option>
                    <option value="assembly">{adminText("Elemente zusammenführen")}</option>
                  </Select>
                </Field>
              )}
              {(scroll3d || (motionStory && section.design.motionEffect === "studio")) && (
                <details className="cms-details">
                  <summary>{adminText("Eigene 3D-Szene verwenden")}</summary>
                  <p className="cms-hint">
                    {adminText(
                      "Der Abschnitt startet mit dem mitgelieferten Sideboard. Für ein eigenes Modell hinterlegt das Projektteam eine GLB-Datei mit eingebetteten Texturen und einer Animation. Wählen Sie dazu ein Standbild für die Vorschau.",
                    )}
                  </p>
                  <Field
                    label={adminText("Pfad zum 3D-Modell")}
                    hint={adminText(
                      "Leer lassen für das Sideboard. Eigene Dateien liegen unter /assets/motion-story/models/.",
                    )}
                  >
                    <Input
                      value={section.content.motionModel || ""}
                      onChange={event => content("motionModel", event.target.value)}
                      placeholder="/assets/motion-story/models/mein-modell.glb"
                      maxLength={160}
                      aria-invalid={Boolean(
                        section.content.motionModel && !motionStoryModelUrl(section.content.motionModel),
                      )}
                    />
                  </Field>
                </details>
              )}
              {motionStory && (
                <Field
                  label={adminText("Animation startet")}
                  hint={adminText(
                    "Im Editor können Sie beide Einstellungen über „Animation testen“ als Schleife ansehen.",
                  )}
                >
                  <Select
                    value={section.design.motionTrigger || "loop"}
                    onChange={event => design("motionTrigger", event.target.value === "scroll" ? "scroll" : "loop")}
                  >
                    <option value="loop">{adminText("Automatisch im Sichtbereich")}</option>
                    <option value="scroll">{adminText("Beim Scrollen")}</option>
                  </Select>
                </Field>
              )}
              {motionStory && section.design.motionEffect !== "studio" && (
                <Toggle
                  label={adminText("Texte mit den Szenen wechseln")}
                  checked={sceneText}
                  onChange={enabled => design("motionText", enabled)}
                  hint={adminText(
                    "Kurze Titel und ein Satz je Szene. Die Schaltflächen des Heros bleiben an ihrem Platz.",
                  )}
                />
              )}
              {section.type === "creator-engagement" && (
                <div className="cms-inspector-group">
                  <h3>{adminText("Gerätebilder")}</h3>
                  <p className="cms-hint">
                    {adminText(
                      "Das erste Motiv ist die Laptopansicht, das zweite die iPhoneansicht. Verwenden Sie Bilder mit derselben Geräteposition, damit die Live-Inhalte im Bildschirm bleiben.",
                    )}
                  </p>
                  {(["Laptop · Desktop", "iPhone · Mobil"] as const).map((label, index) => (
                    <ImageEditor
                      key={label}
                      label={adminText(label)}
                      value={section.content.images?.[index]}
                      media={media}
                      onUpload={onUpload}
                      onChange={image => {
                        const images = [...(section.content.images || [])];
                        images[index] = image
                          ? engagementPhotoValue(section.content.images?.[index], image)
                          : { src: "", alt: "", position: "50% 50%" };
                        content("images", images);
                      }}
                    />
                  ))}
                </div>
              )}
              {capabilities.gallery && section.type !== "creator-engagement" && (
                <div className="cms-inspector-group">
                  <h3>
                    {adminText("Bilder")} <span>{section.content.images?.length || 0}</span>
                  </h3>
                  {(section.content.images || []).map((image, index) => (
                    <details key={`${section.id}-image-${index}`} className="cms-details" open={index === 0}>
                      <summary>
                        {adminText("Bild")} {index + 1}
                        {image.alt ? ` · ${image.alt}` : ""}
                      </summary>
                      <ImageEditor
                        value={image}
                        onChange={next => {
                          const images = [...(section.content.images || [])];
                          if (next) images[index] = next;
                          else images.splice(index, 1);
                          content("images", images);
                        }}
                        media={media}
                        onUpload={onUpload}
                      />
                      <div className="cms-row">
                        <IconButton
                          label={adminText("Bild {p1} nach vorn verschieben", { p1: String(index + 1) })}
                          disabled={index === 0}
                          onClick={() => {
                            const images = [...(section.content.images || [])];
                            [images[index - 1], images[index]] = [images[index], images[index - 1]];
                            content("images", images);
                          }}
                        >
                          <ArrowUp size={15} />
                        </IconButton>
                        <IconButton
                          label={adminText("Bild {p1} nach hinten verschieben", { p1: String(index + 1) })}
                          disabled={index === (section.content.images?.length || 0) - 1}
                          onClick={() => {
                            const images = [...(section.content.images || [])];
                            [images[index + 1], images[index]] = [images[index], images[index + 1]];
                            content("images", images);
                          }}
                        >
                          <ArrowDown size={15} />
                        </IconButton>
                      </div>
                    </details>
                  ))}
                  <GalleryAdd
                    media={media}
                    onUpload={onUpload}
                    onAdd={image => content("images", [...(section.content.images || []), image])}
                  />
                </div>
              )}
              {capabilities.feed ? (
                <div className="cms-inspector-group">
                  <h3>{adminText("Beiträge auswählen")}</h3>
                  <p className="cms-hint">{adminText("Die neuesten veröffentlichten Beiträge erscheinen zuerst.")}</p>
                  <Field label={adminText("Anzahl der Beiträge")}>
                    <Select
                      value={section.content.blogFeed?.limit ?? ""}
                      onChange={event =>
                        content("blogFeed", {
                          ...section.content.blogFeed,
                          limit: event.target.value ? Number(event.target.value) : undefined,
                        })
                      }
                    >
                      <option value="">{adminText("Alle")}</option>
                      {Array.from({ length: 30 }, (_, index) => index + 1).map(count => (
                        <option key={count} value={count}>
                          {count}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Toggle
                    label={adminText("Link zu allen Beiträgen anzeigen")}
                    hint={adminText("Verwendet automatisch die aktuelle Blog-Adresse.")}
                    checked={Boolean(section.content.blogFeed?.archiveLink)}
                    onChange={archiveLink => content("blogFeed", { ...section.content.blogFeed, archiveLink })}
                  />
                  {onOpenPosts && !hiddenReason && (
                    <Button onClick={onOpenPosts}>{adminText("Beiträge öffnen")}</Button>
                  )}
                </div>
              ) : (
                !liveFixtures &&
                (capabilities.items || (items.length > 0 && capabilities.base !== "hero")) && (
                  <div className="cms-inspector-group">
                    <p className="cms-hint">
                      {capabilities.base === "hero"
                        ? adminText(
                            "Je nach Aufbau erscheinen ein oder zwei Porträts. Die Reihenfolge bestimmt die Auswahl. Bilder und Namen lassen sich auch direkt in der Vorschau ändern.",
                          )
                        : motionStory
                          ? section.design.motionEffect === "assembly"
                            ? adminText(
                                "Die ersten zwei Einträge mit Bild bewegen sich mit dem Hauptmotiv. Weitere Einträge erscheinen darunter.",
                              )
                            : section.design.motionEffect === "glaze"
                              ? adminText(
                                  "Kurze Texte beschreiben die Verwandlung des Hauptmotivs. Zusätzliche Bilder stehen unter der Animation.",
                                )
                              : adminText(
                                  "Die ersten zwei Einträge mit Bild gehören zur Animation. Die Reihenfolge bestimmt den Ablauf.",
                                )
                          : scroll3d
                            ? adminText(
                                "Legen Sie die Reihenfolge, den Startpunkt und die Gestaltung der 3D-Kapitel fest.",
                              )
                            : showcase
                              ? adminText(
                                  "Jeder Eintrag erscheint als kurzer Beleg unter den Schaltflächen: Titel und Symbol, zum Beispiel „Feste Ansprechperson“.",
                                )
                              : adminText(
                                  "Jeder Eintrag hat eigene Felder. Sie können ihn auch direkt auf der Seite verschieben, kopieren oder entfernen.",
                                )}
                    </p>
                    <CollectionManager
                      key={section.id}
                      focusRequest={settingsRequest?.itemId ? settingsRequest : undefined}
                      title={
                        section.type === "faq" || section.type === "accordion"
                          ? adminText("Fragen & Antworten")
                          : section.type === "cards"
                            ? adminText("Karten")
                            : adminText("Einträge")
                      }
                      translate={adminText}
                      entries={items.map(item => ({ id: item.id, title: item.title, search: item.text }))}
                      selected={selectedItemId}
                      quickAdd={
                        !motionStory &&
                        !scroll3d &&
                        capabilities.base !== "hero" &&
                        !section.type.startsWith("creator-")
                      }
                      max={capabilities.base === "hero" ? 2 : 150}
                      onAdd={titles => {
                        const created = (titles?.length ? titles : [""]).map(title => {
                          const item: ContentItem = {
                            id: newId(),
                            title: "",
                            text: "",
                            ...(section.type === "creator-shop"
                              ? { productId: products[0]?.id ?? "", title: products[0]?.title ?? "Produktverweis" }
                              : {}),
                            ...(section.type === "creator-social"
                              ? { platform: "youtube" as const, placeholder: true, format: "video" as const }
                              : {}),
                            ...(section.type === "creator-remix" ? { remixSelection: [] } : {}),
                            ...(section.type === "creator-journey" ? { tags: ["journey", "event"] } : {}),
                            ...(section.type === "creator-lens" ? { lens: { x: 50, y: 50, radius: 25 } } : {}),
                            ...(capabilities.icons ? { icon: "ArrowUpRight" } : {}),
                          };
                          return title ? { ...item, title } : item;
                        });
                        content("items", [...items, ...created]);
                        return created[0]?.id;
                      }}
                      onMove={(id, target) => {
                        const next = moveCollectionItem(
                          items,
                          items.findIndex(item => item.id === id),
                          items.findIndex(item => item.id === target),
                        );
                        if (next !== items) content("items", [...next]);
                      }}
                      onDuplicate={id => {
                        const index = items.findIndex(item => item.id === id);
                        if (index < 0) return;
                        const copy = { ...clone(items[index]), id: newId() };
                        const next = [...items];
                        next.splice(index + 1, 0, copy);
                        content("items", next);
                        return copy.id;
                      }}
                      onRemove={id =>
                        content(
                          "items",
                          items.filter(item => item.id !== id),
                        )
                      }
                    >
                      {(_id, index) => {
                        const item = items[index];
                        return (
                          <ItemFields
                            managed
                            key={item.id}
                            motionStory={motionStory || scroll3d}
                            scroll3d={scroll3d}
                            projectIndex={section.type === "project-index"}
                            topicSearch={capabilities.topicSearch}
                            affiliateLinks={section.type === "affiliate-links"}
                            coachingComparison={section.type === "coaching-comparison"}
                            socialExample={section.type === "creator-social"}
                            shopExample={section.type === "creator-shop"}
                            products={products}
                            item={item}
                            index={index}
                            active={item.id === selectedItemId}
                            supportsImage={capabilities.itemImages}
                            supportsIcon={capabilities.icons}
                            supportsTool={section.type === "creator-tools"}
                            toolTemplates={items}
                            canUp={index > 0}
                            canDown={index < items.length - 1}
                            media={media}
                            onUpload={onUpload}
                            onFocusText={() => focus(item.id)}
                            onChange={next =>
                              content(
                                "items",
                                items.map(candidate => (candidate.id === item.id ? next : candidate)),
                              )
                            }
                            onMove={direction => moveItem(index, direction)}
                            onDuplicate={() => duplicateItem(index)}
                            onDelete={() =>
                              content(
                                "items",
                                items.filter(candidate => candidate.id !== item.id),
                              )
                            }
                          />
                        );
                      }}
                    </CollectionManager>
                  </div>
                )
              )}
              {capabilities.newsletter ? (
                <div className="cms-inspector-group">
                  <h3>{adminText("Anmeldung")}</h3>
                  <Field label={adminText("Beschriftung des Anmeldebuttons")}>
                    <Input
                      value={section.content.primaryLabel || ""}
                      onChange={event => content("primaryLabel", event.target.value)}
                    />
                  </Field>
                  <Field
                    label={adminText("Öffentliche Gruppenkennung (optional)")}
                    hint={adminText(
                      "Die Kennung steht im Newsletter-Bereich bei der Gruppe. Leer lassen für die allgemeine Anmeldung.",
                    )}
                  >
                    <Input
                      value={section.content.newsletterGroupId || ""}
                      onChange={event => content("newsletterGroupId", event.target.value.trim())}
                    />
                  </Field>
                </div>
              ) : (
                !capabilities.showcase && (
                  <details
                    className="cms-details"
                    open={Boolean(section.content.primaryLabel || section.content.secondaryLabel)}
                  >
                    <summary>{adminText("Schaltflächen und Links")}</summary>
                    <Field label={adminText("Erste Schaltfläche · Beschriftung")}>
                      <Input
                        value={section.content.primaryLabel || ""}
                        onChange={event => content("primaryLabel", event.target.value)}
                      />
                    </Field>
                    {!section.content.blogFeed?.archiveLink && (
                      <Field label={adminText("Erste Schaltfläche · Linkziel")}>
                        <LinkPicker
                          allowEmpty={false}
                          label={adminText("Ziel der ersten Schaltfläche")}
                          value={section.content.primaryHref || ""}
                          onChange={href => content("primaryHref", href)}
                        />
                      </Field>
                    )}
                    <Field label={adminText("Zweite Schaltfläche · Beschriftung")}>
                      <Input
                        value={section.content.secondaryLabel || ""}
                        onChange={event => content("secondaryLabel", event.target.value)}
                      />
                    </Field>
                    <Field label={adminText("Zweite Schaltfläche · Linkziel")}>
                      <LinkPicker
                        allowEmpty={false}
                        label={adminText("Ziel der zweiten Schaltfläche")}
                        value={section.content.secondaryHref || ""}
                        onChange={href => content("secondaryHref", href)}
                      />
                    </Field>
                  </details>
                )
              )}
              <details className="cms-details cms-inspector-text-fields">
                <summary>{adminText("Textfelder bei Bedarf öffnen")}</summary>
                <p className="cms-hint">
                  {adminText("Diese einzelnen Felder bearbeiten dieselben Texte wie die Vorschau.")}
                </p>
                <Field label={adminText("Überschrift")}>
                  <Input value={section.content.heading} onChange={event => content("heading", event.target.value)} />
                </Field>
                <Field label={adminText("Unterüberschrift")}>
                  <Input
                    value={section.content.subheading || ""}
                    onChange={event => content("subheading", event.target.value)}
                  />
                </Field>
                <Field label={adminText("Abschnittstext")}>
                  <Textarea
                    rows={5}
                    value={section.content.text || ""}
                    onChange={event => content("text", event.target.value)}
                  />
                </Field>
                {(capabilities.quote || section.content.quote !== undefined) && (
                  <>
                    <Field label={adminText("Zitat")}>
                      <Textarea
                        value={section.content.quote || ""}
                        onChange={event => content("quote", event.target.value)}
                      />
                    </Field>
                    <Field label={adminText("Quelle oder Name")}>
                      <Input
                        value={section.content.attribution || ""}
                        onChange={event => content("attribution", event.target.value)}
                      />
                    </Field>
                  </>
                )}
                <Field label={adminText("Bild- oder Medienunterschrift")}>
                  <Input
                    value={section.content.caption || ""}
                    onChange={event => content("caption", event.target.value)}
                  />
                </Field>
              </details>
              {capabilities.base === "map" ? (
                <>
                  <Field
                    label={adminText("Adresse auf der Karte")}
                    hint={adminText(
                      "Leer lassen für die Unternehmensanschrift aus den allgemeinen Einstellungen. Eine andere Anschrift hier vollständig eingeben.",
                    )}
                  >
                    <Input
                      value={section.content.mapAddress || ""}
                      placeholder={adminText("Unternehmensanschrift verwenden")}
                      onChange={event =>
                        onChange({
                          ...section,
                          content: { ...section.content, mapAddress: event.target.value, videoUrl: "" },
                        })
                      }
                    />
                  </Field>
                  <p className="cms-hint">
                    {adminText(
                      "Google Maps wird erst nach Zustimmung geladen. Die Routen-Schaltfläche bearbeiten Sie unter „Schaltflächen und Links“.",
                    )}
                  </p>
                  <details className="cms-details">
                    <summary>{adminText("Andere Kartenquelle verwenden")}</summary>
                    <Field
                      label={adminText("Einbettungslink")}
                      hint={adminText(
                        "Optional: Google Maps → Teilen → Karten einbetten. Nur die HTTPS-Adresse verwenden. Ein Link hier ersetzt die automatische Adresssuche. Auch OpenStreetMap-Einbettungslinks sind möglich.",
                      )}
                    >
                      <Input
                        type="url"
                        value={section.content.videoUrl || ""}
                        onChange={event => content("videoUrl", event.target.value)}
                      />
                    </Field>
                  </details>
                </>
              ) : (
                !motionStory &&
                (capabilities.base === "video" || section.content.videoUrl !== undefined) && (
                  <Field
                    label={adminText("Video-Adresse")}
                    hint={adminText("Vollständige HTTPS-Adresse. Externe Medien werden erst nach Zustimmung geladen.")}
                  >
                    <Input
                      type="url"
                      value={section.content.videoUrl || ""}
                      onChange={event => content("videoUrl", event.target.value)}
                    />
                  </Field>
                )
              )}
              <details className="cms-details">
                <summary>{adminText("Abschnitt-Einstellungen")}</summary>
                <Field
                  label={adminText("Name im Seitenaufbau")}
                  hint={adminText("Dieser Name erscheint nur in der Verwaltung.")}
                >
                  <Input value={section.name} onChange={event => onChange({ ...section, name: event.target.value })} />
                </Field>
                <Field
                  label={adminText("Sprungmarke")}
                  hint={adminText("Ohne #, zum Beispiel beratung. Erreichbar über /seite#beratung.")}
                >
                  <DraftAddressInput
                    key={section.id}
                    value={section.anchor || ""}
                    maxLength={100}
                    normalize={value => value.replace(/[^a-zA-Z0-9_-]/g, "")}
                    validate={value =>
                      usedAnchors.includes(value || section.id)
                        ? adminText("Diese Sprungmarke ist auf der Seite bereits vergeben.")
                        : undefined
                    }
                    onCommit={anchor => onChange({ ...section, anchor })}
                  />
                </Field>
              </details>
            </>
          )
        ) : (
          <>
            <Field label={adminText("Farbschema")}>
              <div className="cms-theme-options" role="group" aria-label={adminText("Farbschema")}>
                {(
                  [
                    { value: "light", label: "Hell" },
                    { value: "dark", label: "Dunkel" },
                    { value: "soft", label: "Sanft" },
                    { value: "accent", label: "Akzent" },
                  ] as const
                ).map(theme => (
                  <button
                    type="button"
                    key={theme.value}
                    aria-pressed={section.design.theme === theme.value}
                    onClick={() => design("theme", theme.value)}
                  >
                    <span className={`cms-theme-swatch cms-theme-swatch--${theme.value}`}>Aa</span>
                    {adminText(theme.label)}
                  </button>
                ))}
              </div>
            </Field>
            {capabilities.heroLayout && (
              <Field
                label={adminText("Darstellung des Einstiegs")}
                hint={adminText("Wählen Sie, wie Text und Bilder in diesem Einstieg angeordnet werden.")}
              >
                <Select
                  value={
                    showcase && !["portrait", "panorama"].includes(section.design.heroLayout || "")
                      ? "split"
                      : section.design.heroLayout || "auto"
                  }
                  onChange={event => design("heroLayout", event.target.value as SectionDesign["heroLayout"])}
                >
                  {!showcase && <option value="auto">{adminText("Automatisch")}</option>}
                  <option value="panorama">{adminText(showcase ? "Panorama" : "Bildwand")}</option>
                  <option value="split">{adminText("Nebeneinander")}</option>
                  <option value="portrait">{adminText("Porträtfokus")}</option>
                  {!showcase && (
                    <>
                      <option value="compact">{adminText("Kompakter Einstieg")}</option>
                      <option value="bento">{adminText("Bildraster")}</option>
                    </>
                  )}
                </Select>
              </Field>
            )}
            <details className="cms-details cms-inspector-more">
              <summary>{adminText("Mehr Gestaltung: Farben, Schrift, Abstände, Bewegung")}</summary>
              <SectionColorEditor design={section.design} onChange={design => onChange({ ...section, design })} />
              <AppearanceFields
                value={section.design}
                onChange={appearance => onChange({ ...section, design: { ...section.design, ...appearance } })}
              />
              {scroll3d && (
                <Field label={adminText("Wiedergabe")}>
                  <Select
                    value={section.design.scroll3dPlayback ?? "scroll"}
                    onChange={event => design("scroll3dPlayback", event.target.value === "loop" ? "loop" : undefined)}
                  >
                    <option value="scroll">{adminText("Beim Scrollen")}</option>
                    <option value="loop">{adminText("Automatische Schleife")}</option>
                  </Select>
                </Field>
              )}
              {scroll3d && section.design.scroll3dPlayback !== "loop" && (
                <Field
                  label={adminText("Scrollstrecke pro Kapitel")}
                  hint={adminText("In Bildschirmhöhen. Die Kamerafahrt folgt dem Scrollen in beide Richtungen.")}
                >
                  <Input
                    type="range"
                    min=".5"
                    max="1.8"
                    step=".1"
                    value={section.design.scroll3dLength ?? 0.9}
                    onChange={event => design("scroll3dLength", Number(event.target.value))}
                  />
                  <output>{section.design.scroll3dLength ?? 0.9}×</output>
                </Field>
              )}
              <div className="cms-inspector-group">
                <h3>{adminText("Typografie")}</h3>
                <Field label={adminText("Überschriftenschrift")}>
                  <Select
                    value={section.design.headingFont}
                    onChange={event => design("headingFont", event.target.value as SectionDesign["headingFont"])}
                  >
                    <option value="display">{adminText("Markenschrift")}</option>
                    <option value="sans">{adminText("Textschrift")}</option>
                  </Select>
                </Field>
                <Field
                  label={adminText("Schriftgröße · {p1} %", { p1: String(Math.round(section.design.fontScale * 100)) })}
                >
                  <input
                    type="range"
                    className="cms-range"
                    min="0.75"
                    max="1.4"
                    step="0.05"
                    value={section.design.fontScale}
                    onChange={event => design("fontScale", Number(event.target.value))}
                  />
                </Field>
                <Field label={adminText("Textausrichtung")}>
                  <Select
                    value={section.design.align}
                    onChange={event => design("align", event.target.value as SectionDesign["align"])}
                  >
                    <option value="left">{adminText("Linksbündig")}</option>
                    <option value="center">{adminText("Zentriert")}</option>
                  </Select>
                </Field>
              </div>
              <div className="cms-inspector-group">
                <h3>{adminText("Aufbau")}</h3>
                <Field label={adminText("Abstände")}>
                  <Select
                    value={section.design.spacing}
                    onChange={event => design("spacing", event.target.value as SectionDesign["spacing"])}
                  >
                    <option value="compact">{adminText("Kompakt")}</option>
                    <option value="normal">Normal</option>
                    <option value="airy">{adminText("Großzügig")}</option>
                  </Select>
                </Field>
                <Field label={adminText("Inhaltsbreite")}>
                  <Select
                    value={section.design.width}
                    onChange={event => design("width", event.target.value as SectionDesign["width"])}
                  >
                    <option value="normal">{adminText("Lesebreite")}</option>
                    <option value="wide">{adminText("Breit")}</option>
                    <option value="full">{adminText("Volle Breite")}</option>
                  </Select>
                </Field>
                {capabilities.imageSide && (
                  <Field label={adminText("Bildposition im Layout")}>
                    <Select
                      value={section.design.imageSide}
                      onChange={event => design("imageSide", event.target.value as SectionDesign["imageSide"])}
                    >
                      <option value="left">{adminText("Bild links")}</option>
                      <option value="right">{adminText("Bild rechts")}</option>
                    </Select>
                  </Field>
                )}
                {capabilities.columns && templateSlot !== "shop-product" && (
                  <Field label={adminText("Spalten auf großen Bildschirmen")}>
                    <Select
                      value={section.design.columns}
                      onChange={event => design("columns", Number(event.target.value) as SectionDesign["columns"])}
                    >
                      <option value="2">{adminText("2 Spalten")}</option>
                      <option value="3">{adminText("3 Spalten")}</option>
                      <option value="4">{adminText("4 Spalten")}</option>
                    </Select>
                  </Field>
                )}
                <p className="cms-hint">
                  {adminText("Die Anordnung auf kleinen Bildschirmen passt sich automatisch an.")}
                </p>
              </div>
              <div className="cms-inspector-group">
                <h3>Details</h3>
                <Field label={adminText("Eckenradius · {p1} px", { p1: String(section.design.radius) })}>
                  <input
                    type="range"
                    className="cms-range"
                    min="0"
                    max="40"
                    step="2"
                    value={section.design.radius}
                    onChange={event => design("radius", Number(event.target.value))}
                  />
                </Field>
                {!shopSlot && !announcement && (
                  <>
                    <Field label={adminText("Rahmenstärke · {p1} px", { p1: String(section.design.border) })}>
                      <input
                        type="range"
                        className="cms-range"
                        min="0"
                        max="4"
                        step="1"
                        value={section.design.border}
                        onChange={event => design("border", Number(event.target.value))}
                      />
                    </Field>
                    <Field label={adminText("Bewegung")}>
                      <Select
                        value={section.design.animation}
                        onChange={event => design("animation", event.target.value as SectionDesign["animation"])}
                      >
                        <option value="none">{adminText("Keine Animation")}</option>
                        <option value="reveal">{adminText("Sanft einblenden")}</option>
                        <option value="parallax">{adminText("Dezente Bildbewegung")}</option>
                      </Select>
                    </Field>
                    <p className="cms-hint">
                      {adminText("Die Einstellung „Bewegung reduzieren“ des Geräts wird berücksichtigt.")}
                    </p>
                  </>
                )}
              </div>
            </details>
          </>
        )}
      </div>
      {!templateSlot && (
        <div className="cms-inspector-footer">
          <Button onClick={onDuplicate}>
            <Copy size={15} />
            {adminText("Duplizieren")}
          </Button>
          <IconButton label={adminText("Abschnitt entfernen")} className="cms-danger-text" onClick={onDelete}>
            <Trash2 size={17} />
          </IconButton>
        </div>
      )}
    </>
  );
}

function GalleryAdd({
  media,
  onUpload,
  onAdd,
}: {
  media: MediaAsset[];
  onUpload: MediaActions["onUpload"];
  onAdd: (value: NonNullable<SectionContent["image"]>) => void;
}) {
  const { t: adminText } = useAdminLanguage();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <Plus size={16} />
        {adminText("Bild hinzufügen")}
      </Button>
      {open && (
        <MediaPicker
          media={media}
          onUpload={onUpload}
          onClose={() => setOpen(false)}
          onSelect={asset => {
            onAdd({ src: asset.url, alt: asset.alt, position: asset.position || "50% 50%" });
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
