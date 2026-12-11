"use client";

import { useEffect, type RefObject } from "react";

/**
 * Opens and closes a website menu that is a dialog (designs with a menu button). On the website it is a modal dialog
 * over the page. In the CMS canvas a modal dialog would cover the whole CMS (the top layer ignores the preview), so
 * there it opens in place (show instead of showModal) and stays inside the preview (canvas-editor.css); a tap beside
 * it, Escape or a canvas that switches to a layout without the menu button closes it.
 */
export function useSiteMenu({
  open,
  setOpen,
  editable = false,
  dialog,
  toggle,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  editable?: boolean;
  dialog: RefObject<HTMLDialogElement | null>;
  toggle: RefObject<HTMLButtonElement | null>;
}) {
  useEffect(() => {
    const menu = dialog.current;
    if (open && menu && !menu.open) {
      if (editable) menu.show();
      else menu.showModal();
    }
    if (!open && menu?.open) {
      // On the canvas the focus only returns to the menu button when it was in the menu: a tap on a section beside the
      // menu keeps the editor where it is.
      const inside = menu.contains(document.activeElement);
      menu.close();
      if (!editable) toggle.current?.focus();
      else if (inside) toggle.current?.focus({ preventScroll: true });
    }
  }, [open, editable, dialog, toggle]);
  useEffect(() => {
    if (!editable || !open) return;
    const menu = dialog.current;
    const closeOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menu?.contains(target) && !toggle.current?.contains(target)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const layout = new ResizeObserver(() => {
      if (!toggle.current?.offsetWidth) setOpen(false);
    });
    if (toggle.current) layout.observe(toggle.current);
    document.addEventListener("pointerdown", closeOutside, true);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      layout.disconnect();
      document.removeEventListener("pointerdown", closeOutside, true);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [editable, open, setOpen, dialog, toggle]);
}
