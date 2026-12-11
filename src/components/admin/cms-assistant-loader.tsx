"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";
import { LAUNCHER_TYPING, launcherScroll } from "@/lib/launcher-tuck";
import type { CmsAssistantProps } from "./cms-assistant";
import { loadArea } from "./workspace-area";

/**
 * The floating assistant of the workspace. It loads after the workspace is on screen, together with the section
 * library and the validation it needs for page plans. Without a connection the button simply stays away; the next
 * area that shows it asks again.
 */
const Assistant = dynamic(
  () =>
    loadArea(
      () => import("./cms-assistant").then(module => module.CmsAssistant),
      () => null,
    ),
  { ssr: false },
);

/**
 * Marks the root while the page moves down or someone types. On phones the styles then move the round button out of
 * the way (src/lib/launcher-tuck.ts); wider screens ignore the mark.
 */
function useLauncherTuck() {
  useEffect(() => {
    const root = document.documentElement;
    let scroll = { top: window.scrollY, tucked: false };
    let typing = false;
    let frame = 0;
    const apply = () => {
      if (scroll.tucked || typing) root.dataset.cmsFab = "tucked";
      else delete root.dataset.cmsFab;
    };
    const entry = (target: EventTarget | null) =>
      target instanceof Element && target.matches(LAUNCHER_TYPING) && !target.closest(".assistant-host");
    const onScroll = () => {
      frame ||= requestAnimationFrame(() => {
        frame = 0;
        scroll = launcherScroll(scroll, window.scrollY, root.scrollHeight - window.innerHeight);
        apply();
      });
    };
    const onFocusIn = (event: FocusEvent) => {
      typing = entry(event.target);
      apply();
    };
    const onFocusOut = (event: FocusEvent) => {
      typing = entry(event.relatedTarget);
      apply();
    };
    typing = entry(document.activeElement);
    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      delete root.dataset.cmsFab;
    };
  }, []);
}

export function CmsAssistantLoader(props: CmsAssistantProps) {
  useLauncherTuck();
  return <Assistant {...props} />;
}
