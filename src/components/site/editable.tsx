"use client";

import Link from "next/link";
import { useSectionContentEditable } from "./heading-level";
import { isClientPageLink, siteNavigationEvent } from "@/lib/navigation";
import { pageConsentScriptsActive } from "@/lib/consent/runtime";
import {
  createContext,
  useContext,
  useEffect,
  useSyncExternalStore,
  type ButtonHTMLAttributes,
  type ComponentType,
  type CSSProperties,
  type DetailsHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
} from "react";
import { ImagePlus, Maximize2 } from "lucide-react";
import type { ContentItem, ImagePosition, ImageValue, MediaAsset } from "@/lib/types";
import { textWithBreaks } from "./text-wrap";
import { isolatedImage } from "@/lib/isolated-media";
import { useAdminLanguage } from "@/components/admin/admin-language";

export const SiteInteractionContext = createContext<{ isolated: boolean; localMediaOnly?: boolean }>({
  isolated: false,
});
export const SiteMediaContext = createContext<MediaAsset[] | undefined>(undefined);
export const SiteMediaAdapterContext = createContext<
  { upload: (file: File) => Promise<MediaAsset>; isolated?: boolean } | undefined
>(undefined);
export const siteMediaUploadedEvent = "hp:media-uploaded";

export function teamEmailLabel(item: Pick<ContentItem, "title" | "label" | "email">) {
  const visible = `${item.label === "Sekretariat" ? "Sekretariat: " : ""}${item.email || ""}`;
  return `${visible} – ${item.label === "Sekretariat" ? `E-Mail an das Sekretariat von ${item.title}` : `E-Mail an ${item.title}`}`;
}

type TextTag = "h1" | "h2" | "h3" | "h4" | "p" | "span" | "div" | "figcaption" | "blockquote";
export type EditableTextProps = {
  as?: TextTag;
  value?: string;
  editable?: boolean;
  onChange?: (value: string) => void;
  className?: string;
  label?: string;
  style?: CSSProperties;
  id?: string;
};
export type EditableImageProps = {
  image?: ImageValue;
  editable?: boolean;
  onChange?: (image: ImageValue) => void;
  className?: string;
  priority?: boolean;
  sizes?: string;
  caption?: boolean;
  onOpen?: (button: HTMLButtonElement) => void;
  editLabel?: string;
  openLabel?: string;
  /** false: the picture is shown from its own file only, without the narrower versions of the public page (for slots
   * that show interface screenshots or fine line art). One picture is exempted in the CMS (ImageValue.original). */
  responsive?: boolean;
};
export type ContentLinkProps = {
  href?: string;
  editable?: boolean;
  children: ReactNode;
  className?: string;
  label?: string;
  download?: boolean;
  target?: "_blank";
  sponsored?: boolean;
  current?: "page";
  editField?: "primaryHref" | "secondaryHref" | "href";
  editItemId?: string;
};

// The editor versions of text, picture and link live in ./editing.tsx and register here. The CMS imports that module
// with its editors, so they are present before the first preview renders; the public page never loads it.
export type SiteEditing = {
  Text: ComponentType<EditableTextProps>;
  Image: ComponentType<EditableImageProps>;
  Link: ComponentType<ContentLinkProps>;
};
let siteEditing: SiteEditing | undefined;
const editingListeners = new Set<() => void>();
export function registerSiteEditing(parts: SiteEditing) {
  siteEditing = parts;
  for (const notify of editingListeners) notify();
}
const subscribeEditing = (notify: () => void) => {
  editingListeners.add(notify);
  return () => {
    editingListeners.delete(notify);
  };
};
const currentEditing = () => siteEditing;
/** The editor parts where something is editable. A caller that did not import ./editing itself gets them after loading. */
function useSiteEditing(editable?: boolean) {
  const parts = useSyncExternalStore(subscribeEditing, currentEditing, currentEditing);
  useEffect(() => {
    if (editable && !siteEditing) void import("./editing");
  }, [editable]);
  return editable ? parts : undefined;
}

export function EditableText(props: EditableTextProps) {
  const editing = useSiteEditing(useSectionContentEditable(props.editable));
  if (editing) return <editing.Text {...props} />;
  const { as: Tag = "p", value, className = "", style, id } = props;
  if (!value) return null;
  return (
    <Tag id={id} className={className} style={style}>
      {textWithBreaks(value)}
    </Tag>
  );
}

/** Canvas fields must not sit inside another interactive control. */
export function EditableChoice({
  editable,
  onChoose,
  elementRef,
  children,
  ...props
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "onFocus" | "onSelect" | "ref"> & {
  editable?: boolean;
  onChoose: () => void;
  elementRef?: (node: HTMLElement | null) => void;
}) {
  if (!editable)
    return (
      <button {...props} ref={elementRef} onClick={onChoose}>
        {children}
      </button>
    );
  const {
    type: _type,
    role: _role,
    tabIndex: _tabIndex,
    disabled: _disabled,
    onKeyDown: _onKeyDown,
    "aria-selected": selected,
    "aria-expanded": _expanded,
    "aria-pressed": _pressed,
    ...group
  } = props;
  return (
    <div
      {...(group as HTMLAttributes<HTMLDivElement>)}
      ref={elementRef}
      role="group"
      data-editable-choice=""
      data-selected={selected ? "" : undefined}
      onClick={onChoose}
      onFocusCapture={onChoose}
    >
      {children}
    </div>
  );
}

export function ContentDisclosure({
  editable,
  summary,
  children,
  ...props
}: Omit<DetailsHTMLAttributes<HTMLDetailsElement>, "children"> & {
  editable?: boolean;
  summary: ReactNode;
  children: ReactNode;
}) {
  if (!editable)
    return (
      <details {...props}>
        <summary>{summary}</summary>
        {children}
      </details>
    );
  const { open: _open, name: _name, onToggle: _onToggle, ...group } = props;
  return (
    <div {...(group as HTMLAttributes<HTMLDivElement>)} data-editable-disclosure="" data-open="" role="group">
      <div data-editable-summary="">{summary}</div>
      {children}
    </div>
  );
}

export function safeHref(href?: string) {
  if (!href) return "#";
  const value = href.trim();
  if (/^(?:https?:\/\/|mailto:|tel:|\/|#)/i.test(value) && !value.startsWith("//")) return value;
  return "#";
}

export function ContentLink(props: ContentLinkProps) {
  const { href, editable, children, className = "", label, download, target, sponsored, current } = props;
  const editing = useSiteEditing(editable);
  if (editing) return <editing.Link {...props} />;
  if (editable)
    return (
      <div className={className} data-content-link="">
        {children}
      </div>
    );
  const destination = safeHref(href);
  if (!sponsored && isClientPageLink(destination, { download, target }))
    return (
      <Link
        href={destination}
        onNavigate={event => {
          if (pageConsentScriptsActive()) {
            event.preventDefault();
            window.location.assign(destination);
            return;
          }
          window.dispatchEvent(new CustomEvent(siteNavigationEvent, { detail: { href: destination } }));
        }}
        className={className}
        aria-label={label}
        aria-current={current}
      >
        {children}
      </Link>
    );
  return (
    <a
      href={destination}
      className={className}
      aria-label={label}
      aria-current={current}
      download={download || undefined}
      target={target}
      rel={sponsored ? "sponsored noopener noreferrer" : target ? "noopener noreferrer" : undefined}
    >
      {children}
    </a>
  );
}

export function EditableImage(props: EditableImageProps) {
  const { t } = useAdminLanguage();
  const editing = useSiteEditing(useSectionContentEditable(props.editable));
  const { localMediaOnly } = useContext(SiteInteractionContext);
  if (editing) return <editing.Image {...props} />;
  const {
    image,
    className = "",
    priority = false,
    sizes,
    responsive = true,
    caption = false,
    onOpen,
    openLabel,
  } = props;
  if (!image) return null;
  const displayImage = localMediaOnly ? isolatedImage(image) : image;
  const current = displayImage ?? { src: "", alt: "", position: "50% 50%" as ImagePosition };
  return (
    <figure className={`ws-image ${className}`}>
      {current.src ? (
        <img
          src={current.src}
          alt={current.alt}
          width={displayImage?.width || 1300}
          height={displayImage?.height || 900}
          srcSet={responsive ? displayImage?.srcSet : undefined}
          style={{ objectPosition: current.position }}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          decoding="async"
          sizes={responsive ? sizes || image?.sizes : undefined}
        />
      ) : (
        <div className="ws-image-empty">
          <ImagePlus aria-hidden="true" />
          <span>{t("Bild hinzufügen")}</span>
        </div>
      )}
      {current.src && onOpen && (
        <button
          type="button"
          className="ws-gallery-open-image"
          aria-label={
            openLabel
              ? `${openLabel} – ${current.alt || current.caption || "Photo"}`
              : `${current.alt || current.caption || "Bild"} – Großansicht öffnen`
          }
          aria-haspopup="dialog"
          onClick={event => {
            event.preventDefault();
            event.stopPropagation();
            onOpen(event.currentTarget);
          }}
        >
          <span className="ws-gallery-open-cue" aria-hidden="true">
            <Maximize2 size={20} />
          </span>
        </button>
      )}
      {caption && current.caption && <figcaption>{current.caption}</figcaption>}
    </figure>
  );
}
