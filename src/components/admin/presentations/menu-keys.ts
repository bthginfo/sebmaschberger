import type { KeyboardEvent } from "react";

/**
 * Keyboard for a `role="menu"`: the arrow keys, Home and End move through the
 * entries, Escape closes the menu and hands the focus back to its button.
 */
export function menuKeys(event: KeyboardEvent<HTMLElement>, close: () => void) {
  const menu = event.currentTarget;
  if (event.key === "Escape") {
    menu.parentElement?.querySelector<HTMLElement>('[aria-haspopup="menu"]')?.focus({ preventScroll: true });
    close();
    return;
  }
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const entries = [...menu.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)')];
  if (!entries.length) return;
  const at = entries.indexOf(document.activeElement as HTMLElement);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? entries.length - 1
        : (at + (event.key === "ArrowDown" ? 1 : -1) + entries.length) % entries.length;
  event.preventDefault();
  entries[next].focus();
}
