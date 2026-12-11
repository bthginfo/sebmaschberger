"use client";

// Static rendering of flyer panels and elements at the editor's base scale (8 px per mm). The canvas, the previews
// in lists and dialogs and the PDF measurement all use these components, so they show the same layout.

import { memo, type CSSProperties, type ReactNode } from "react";
import { logoFile } from "@/lib/flyers/brand";
import { fontFaceCss, previewFontCss } from "@/lib/flyers/fonts";
import { visibleSource } from "@/lib/flyers/geometry";
import { flyerIcon } from "@/lib/flyers/icons";
import { qrMatrix, qrPath } from "@/lib/flyers/qr";
import { MITER_LIMIT, shapeHitPath, shapeParts } from "@/lib/flyers/shapes";
import type { FlyerElement, FlyerPanel, ImageCrop, TextElement } from "@/lib/flyers/schema";
import { textHtml, textRootCss } from "@/lib/flyers/text-html";
import { EDITOR_PX_PER_MM as S } from "@/lib/flyers/units";
import { GraphicSvg } from "./graphic-view";
import { useFlyerText } from "./i18n";
import styles from "./flyers.module.css";

/**
 * @font-face rules of the embedded print fonts and of the small name previews of the font picker, rendered once by the
 * Flyer Studio. A rule loads nothing by itself: the browser fetches a file only when text on screen uses it.
 */
export function FlyerFonts() {
  return <style>{`${fontFaceCss()}\n${previewFontCss()}`}</style>;
}

export function elementBoxStyle(
  element: Pick<FlyerElement, "x" | "y" | "w" | "h" | "rotation" | "opacity">,
  autoHeight = false,
): CSSProperties {
  return {
    position: "absolute",
    left: element.x * S,
    top: element.y * S,
    width: element.w * S,
    height: autoHeight ? undefined : element.h * S,
    minHeight: autoHeight ? element.h * S : undefined,
    transform: element.rotation ? `rotate(${element.rotation}deg)` : undefined,
    opacity: element.opacity < 1 ? element.opacity : undefined,
  };
}

/** An image inside a frame, cropped like in the PDF. */
export function CroppedImage({
  src,
  natural,
  crop,
  w,
  h,
  radius = 0,
  alt = "",
  filter,
}: {
  src: string;
  natural: { w: number; h: number };
  crop: ImageCrop;
  w: number;
  h: number;
  radius?: number;
  alt?: string;
  filter?: string;
}) {
  const { sx, sy, scale } = visibleSource(natural, crop, { w, h });
  return (
    <div
      className={styles.imageFrame}
      style={{ width: w * S, height: h * S, borderRadius: Math.min(radius, w / 2, h / 2) * S }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- print images keep their original pixels */}
      <img
        src={src}
        alt={alt}
        draggable={false}
        decoding="async"
        style={{
          width: natural.w * scale * S,
          height: natural.h * scale * S,
          left: -sx * scale * S,
          top: -sy * scale * S,
          filter,
        }}
      />
    </div>
  );
}

export function TextContent({ element }: { element: Pick<TextElement, "style" | "paragraphs"> }) {
  return (
    <div
      className={styles.text}
      style={textRootCss(element.style) as CSSProperties}
      dangerouslySetInnerHTML={{ __html: textHtml(element) }}
    />
  );
}

/**
 * A shape as SVG paths in millimetres. Lines, curves and the wave also get a wide invisible stroke (`data-hit`): only
 * that part takes the pointer, so a click into the empty frame of a diagonal line reaches what lies below it.
 */
function ShapeSvg({ element }: { element: Extract<FlyerElement, { type: "shape" }> }) {
  const hit = shapeHitPath(element);
  return (
    <svg
      className={styles.svg}
      width={element.w * S}
      height={element.h * S}
      viewBox={`0 0 ${element.w} ${element.h}`}
      aria-hidden="true"
      data-shape={element.shape}
    >
      {shapeParts(element).map((part, index) => (
        <path
          key={index}
          d={part.d}
          fill={part.fill ?? "none"}
          stroke={part.stroke ?? "none"}
          strokeWidth={part.stroke ? part.width : undefined}
          strokeDasharray={part.dash?.join(" ")}
          strokeLinecap={part.cap}
          strokeLinejoin={part.join}
          strokeMiterlimit={MITER_LIMIT}
        />
      ))}
      {hit && <path d={hit} className={styles.hitPath} data-hit="" />}
    </svg>
  );
}

function QrSvg({ element }: { element: Extract<FlyerElement, { type: "qr" }> }) {
  const { t } = useFlyerText();
  const matrix = qrMatrix(element.qr);
  const size = Math.min(element.w, element.h);
  return (
    <svg
      className={styles.svg}
      width={element.w * S}
      height={element.h * S}
      viewBox={`0 0 ${element.w} ${element.h}`}
      aria-hidden="true"
    >
      {element.background && <rect width={element.w} height={element.h} fill={element.background} />}
      {matrix ? (
        <path
          transform={`translate(${(element.w - size) / 2} ${(element.h - size) / 2}) scale(${size})`}
          d={qrPath(matrix).d}
          fill={element.color}
        />
      ) : (
        <text
          x={element.w / 2}
          y={element.h / 2}
          textAnchor="middle"
          dominantBaseline="middle"
          fontSize={Math.max(2, size / 9)}
          fill="#8b8e96"
        >
          {t("QR-Code: Inhalt fehlt")}
        </text>
      )}
    </svg>
  );
}

function IconSvg({ element }: { element: Extract<FlyerElement, { type: "icon" }> }) {
  const icon = flyerIcon(element.icon);
  const size = Math.min(element.w, element.h);
  return (
    <svg
      className={styles.svg}
      width={element.w * S}
      height={element.h * S}
      viewBox={`0 0 ${element.w} ${element.h}`}
      aria-hidden="true"
    >
      <g
        transform={`translate(${(element.w - size) / 2} ${(element.h - size) / 2}) scale(${size / 24})`}
        fill="none"
        stroke={element.color}
        strokeWidth={element.strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {icon?.paths.map((d, index) => (
          <path key={index} d={d} />
        ))}
      </g>
    </svg>
  );
}

/** The visible content of an element, without position. */
export function ElementContent({ element }: { element: FlyerElement }) {
  switch (element.type) {
    case "text":
      return <TextContent element={element} />;
    case "image":
      return (
        <CroppedImage
          src={element.src}
          natural={element.natural}
          crop={element.crop}
          w={element.w}
          h={element.h}
          radius={element.radius}
          alt={element.alt}
        />
      );
    case "logo": {
      const file = logoFile(element.src, element.variant);
      return (
        <CroppedImage
          src={file.src}
          natural={element.natural}
          crop={{ zoom: 1, x: 0.5, y: 0.5 }}
          w={element.w}
          h={element.h}
          filter={file.recolor ? "brightness(0) invert(1)" : undefined}
        />
      );
    }
    case "shape":
      return <ShapeSvg element={element} />;
    case "qr":
      return <QrSvg element={element} />;
    case "icon":
      return <IconSvg element={element} />;
    case "graphic":
      return <GraphicSvg element={element} />;
  }
}

export function PanelBackground({ panel, width, height }: { panel: FlyerPanel; width: number; height: number }) {
  const image = panel.background.image;
  return (
    <>
      <div className={styles.panelColor} style={{ background: panel.background.color }} />
      {image && (
        <div className={styles.panelImage} style={{ opacity: image.opacity }}>
          <CroppedImage src={image.src} natural={image.natural} crop={image.crop} w={width} h={height} />
        </div>
      )}
    </>
  );
}

/** A complete panel at base scale; `scale` shrinks it for previews. */
export const PanelView = memo(function PanelView({
  panel,
  width,
  height,
  scale = 1,
  children,
  className = "",
}: {
  panel: FlyerPanel;
  width: number;
  height: number;
  scale?: number;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`${styles.previewBox} ${className}`}
      style={{ width: width * S * scale, height: height * S * scale }}
      aria-hidden="true"
    >
      <div className={styles.paper} style={{ width: width * S, height: height * S, transform: `scale(${scale})` }}>
        <PanelBackground panel={panel} width={width} height={height} />
        {panel.elements
          .filter(element => !element.hidden)
          .map(element => (
            <div key={element.id} style={elementBoxStyle(element, element.type === "text")}>
              <ElementContent element={element} />
            </div>
          ))}
        {children}
      </div>
    </div>
  );
});
