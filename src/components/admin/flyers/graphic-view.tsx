"use client";

// Drawing graphics of the catalog (src/lib/flyers/graphics.ts) as SVG: on the page, in previews and in the "Grafiken"
// panel. The catalog arrives as its own chunk the first time something needs it.

import { useEffect, useSyncExternalStore } from "react";
import {
  graphicParts,
  loadGraphicCatalog,
  loadedGraphicCatalog,
  subscribeGraphicCatalog,
  type GraphicArt,
  type GraphicCatalog,
} from "@/lib/flyers/graphics";
import { MITER_LIMIT } from "@/lib/flyers/shapes";
import type { GraphicElement } from "@/lib/flyers/schema";
import { EDITOR_PX_PER_MM as S } from "@/lib/flyers/units";
import styles from "./flyers.module.css";

/**
 * The graphics catalog, or null while it loads. `load` false only listens (e.g. the canvas of a page without graphics
 * does not fetch it); a failed load is retried the next time a component asks for it.
 */
export function useGraphicCatalog(load = true): GraphicCatalog | null {
  const catalog = useSyncExternalStore(subscribeGraphicCatalog, loadedGraphicCatalog, () => null);
  useEffect(() => {
    if (load && !catalog) void loadGraphicCatalog().catch(() => undefined);
  }, [load, catalog]);
  return catalog;
}

/** The parts of a graphic as SVG paths in the frame's millimetres; `hit` adds wide invisible strokes to grab thin lines. */
export function GraphicPaths({ art, hit = false }: { art: GraphicArt; hit?: boolean }) {
  return (
    <>
      {art.parts.map((part, index) => (
        <path
          key={index}
          d={part.d}
          fill={part.fill ?? "none"}
          stroke={part.stroke ?? "none"}
          strokeWidth={part.stroke ? part.width : undefined}
          strokeLinecap={part.stroke ? part.cap : undefined}
          strokeLinejoin={part.stroke ? part.join : undefined}
          strokeMiterlimit={part.stroke ? MITER_LIMIT : undefined}
          opacity={part.alpha < 1 ? part.alpha : undefined}
        />
      ))}
      {hit &&
        art.parts
          .filter(part => part.stroke)
          .map((part, index) => <path key={`hit${index}`} d={part.d} className={styles.hitPath} data-hit="" />)}
    </>
  );
}

/** A graphic element on the page or in a preview. Unknown graphics (no longer in the catalog) show a dashed frame. */
export function GraphicSvg({ element }: { element: GraphicElement }) {
  const catalog = useGraphicCatalog();
  const def = catalog?.get(element.graphic);
  const art = def ? graphicParts(element, def) : null;
  return (
    <svg
      className={styles.svg}
      width={element.w * S}
      height={element.h * S}
      viewBox={`0 0 ${element.w} ${element.h}`}
      aria-hidden="true"
      data-graphic={element.graphic}
      style={art?.clip ? { clipPath: "inset(0)" } : undefined}
    >
      {art ? (
        <GraphicPaths art={art} hit={def?.thin} />
      ) : (
        catalog && (
          <rect
            x={0.25}
            y={0.25}
            width={Math.max(0, element.w - 0.5)}
            height={Math.max(0, element.h - 0.5)}
            fill="none"
            stroke="#8b8e96"
            strokeWidth={0.3}
            strokeDasharray="1.5 1"
            data-missing=""
          />
        )
      )}
    </svg>
  );
}
