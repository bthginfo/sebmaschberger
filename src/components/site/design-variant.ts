"use client";

import { useEffect, useState } from "react";

import type { DesignVariant } from "@/lib/types";
export type { DesignVariant } from "@/lib/types";
const storageKey = "ws-design-review-v1";
const readVariant = (value: unknown): DesignVariant | null =>
  value === "1" || value === 1
    ? 1
    : value === "2" || value === 2
      ? 2
      : value === "3" || value === 3
        ? 3
        : value === "4" || value === 4
          ? 4
          : value === "5" || value === 5
            ? 5
            : null;

export function useDesignVariant(
  variant?: DesignVariant,
  editable = false,
  configuredVariant?: DesignVariant,
): [DesignVariant, (next: DesignVariant) => void] {
  const defaultVariant = readVariant(configuredVariant) ?? readVariant(process.env.NEXT_PUBLIC_SITE_VARIANT) ?? 1;
  const [active, setActive] = useState<DesignVariant>(variant ?? defaultVariant);
  useEffect(() => {
    if (variant) {
      setActive(variant);
      return;
    }
    if (editable || process.env.NEXT_PUBLIC_DESIGN_REVIEW === "false") {
      setActive(defaultVariant);
      return;
    }
    let persisted: string | null = null;
    try {
      persisted = localStorage.getItem(storageKey);
    } catch {
      /* The URL works when local storage is unavailable. */
    }
    const fromUrl = readVariant(new URLSearchParams(window.location.search).get("design"));
    const next = fromUrl ?? readVariant(persisted) ?? defaultVariant;
    setActive(next);
    if (fromUrl) {
      try {
        localStorage.setItem(storageKey, String(fromUrl));
      } catch {
        /* Optional persistence. */
      }
    }
  }, [variant, editable, defaultVariant]);
  function change(next: DesignVariant) {
    setActive(next);
    try {
      localStorage.setItem(storageKey, String(next));
    } catch {
      /* Optional persistence. */
    }
    const url = new URL(window.location.href);
    url.searchParams.set("design", String(next));
    window.history.replaceState(window.history.state, "", url);
  }
  return [active, change];
}
