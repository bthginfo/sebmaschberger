"use client";

import { useEffect, useRef, useState, type ComponentProps, type ComponentType } from "react";
import type { ConsentManager } from "./consent";
import { consentEvent } from "./consent-event";

type Props = ComponentProps<typeof ConsentManager>;

/**
 * Loads the consent dialog, the statistics client and the script runtime (./consent.tsx) after the page is interactive
 * instead of with it: nothing in them is needed to show the page. Websites without a banner and without statistics or
 * optional services on this page never load them, unless something opens the privacy settings.
 */
export function ConsentLoader(props: Props) {
  const needed = props.site.consent.enabled || props.published?.tracking === true;
  const [Manager, setManager] = useState<ComponentType<Props> | null>(null);
  const [requested, setRequested] = useState(false);
  const reopen = useRef(false);
  const loaded = Manager !== null;
  useEffect(() => {
    if (loaded) return;
    // A click on "Cookie-Einstellungen" before the dialog is there is kept and repeated once it listens.
    const remember = () => {
      reopen.current = true;
      setRequested(true);
    };
    window.addEventListener(consentEvent, remember);
    return () => window.removeEventListener(consentEvent, remember);
  }, [loaded]);
  useEffect(() => {
    if (loaded || (!needed && !requested)) return;
    let active = true;
    void import("./consent").then(module => {
      if (active) setManager(() => module.ConsentManager);
    });
    return () => {
      active = false;
    };
  }, [loaded, needed, requested]);
  useEffect(() => {
    if (!loaded || !reopen.current) return;
    reopen.current = false;
    window.dispatchEvent(new Event(consentEvent));
  }, [loaded]);
  return Manager ? <Manager {...props} /> : null;
}
