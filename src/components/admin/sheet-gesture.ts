"use client";

import { useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

export type SheetDetent = "medium" | "large";

/** Drags below this distance are taps. */
export const SHEET_TAP_SLOP = 8;

/**
 * What a finished drag of a sheet's header does: down closes the medium sheet and shrinks the large one, up enlarges.
 */
export function sheetDragOutcome(dy: number, detent: SheetDetent): "close" | SheetDetent | null {
  if (dy > 90) return detent === "large" ? "medium" : "close";
  if (dy < -40) return "large";
  return null;
}

/**
 * iOS-like bottom sheet on phones: drag the header down to close (or to the medium height),
 * drag it up for the large height. Buttons inside the header keep their own clicks. The grabber is a button too
 * (a tap toggles the height), and it is where a finger starts to drag, so a drag begins on it as well.
 */
export function useSheetGesture(onClose: () => void) {
  const [detent, setDetent] = useState<SheetDetent>("medium");
  const drag = useRef<{ y: number; sheet: HTMLElement; id: number; dy: number } | null>(null);
  function reset() {
    const current = drag.current;
    drag.current = null;
    if (!current) return 0;
    current.sheet.style.transform = "";
    current.sheet.style.transition = "";
    return current.dy;
  }
  const handlers = {
    onPointerDown(event: ReactPointerEvent<HTMLElement>) {
      if (event.pointerType === "mouse") return;
      const control = (event.target as Element).closest("button, a, input, select, textarea");
      const grabber = control?.matches(".cms-sheet-grabber") ?? false;
      if (control && !grabber) return;
      const sheet = event.currentTarget.closest<HTMLElement>("[data-sheet]");
      if (!sheet || !matchMedia("(max-width: 760px)").matches) return;
      drag.current = { y: event.clientY, sheet, id: event.pointerId, dy: 0 };
      // A touch stays with the element it started on. Capturing it for the header would take the tap from the grabber.
      if (!grabber) event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove(event: ReactPointerEvent<HTMLElement>) {
      const current = drag.current;
      if (!current || current.id !== event.pointerId) return;
      current.dy = event.clientY - current.y;
      if (Math.abs(current.dy) < SHEET_TAP_SLOP && !current.sheet.style.transform) return;
      current.sheet.style.transition = "none";
      current.sheet.style.transform = `translateY(${Math.max(current.dy, -48)}px)`;
    },
    onPointerUp(event: ReactPointerEvent<HTMLElement>) {
      if (!drag.current || drag.current.id !== event.pointerId) return;
      const outcome = sheetDragOutcome(reset(), detent);
      if (outcome === "close") onClose();
      else if (outcome) setDetent(outcome);
    },
    onPointerCancel() {
      reset();
    },
  };
  return { detent, setDetent, handlers };
}
