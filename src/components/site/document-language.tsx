"use client";

import { useEffect } from "react";

/**
 * Public pages are prerendered with the site's base language (the root layout reads no request headers).
 * Pages in another language correct the document language once they are shown; the site wrapper already
 * carries the page language in the prerendered HTML.
 */
export function DocumentLanguage({ lang }: { lang: string }) {
  useEffect(() => {
    const previous = document.documentElement.lang;
    document.documentElement.lang = lang;
    return () => {
      document.documentElement.lang = previous;
    };
  }, [lang]);
  return null;
}
