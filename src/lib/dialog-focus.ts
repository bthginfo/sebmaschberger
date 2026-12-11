/**
 * Where the keyboard focus starts when a CMS dialog opens (Modal in src/components/admin/admin-ui.tsx).
 *
 * `showModal()` alone picks the first focusable element in the markup, and React's `autoFocus` does nothing inside a
 * dialog that is still closed while it mounts. So the dialog decides itself:
 *
 *   1. an element marked `data-autofocus`, the explicit wish of the dialog's content (the name of a new page, the
 *      field of the workspace search);
 *   2. with a mouse or a keyboard: a search field, then the first field of the content, if it is in view;
 *   3. otherwise nothing: the dialog itself takes the focus, so a screen reader starts at the title, the next Tab
 *      reaches the first control and a phone does not open its keyboard over a sheet that is there to choose from
 *      (the section library has a search field, but most people pick a card).
 *
 * The functions only read geometry, so tests can pass plain objects.
 */
export interface FocusCandidate {
  getClientRects(): { length: number };
  getBoundingClientRect(): { top: number; bottom: number };
}
export interface DialogLike<T extends FocusCandidate> extends FocusCandidate {
  querySelector(selector: string): T | null;
  querySelectorAll(selector: string): Iterable<T>;
}

export const DIALOG_SEARCH = 'input[type="search"]';
export const DIALOG_WISH = "[data-autofocus]";
/** Fields a person fills in; buttons and links are reached with Tab. */
export const DIALOG_FIELDS =
  '.cms-modal-content :is(input:not([type="hidden"], [type="file"]), select, textarea):not(:disabled)';

export function dialogStart<T extends FocusCandidate>(dialog: DialogLike<T>, touch: boolean): T | null {
  const shown = (element: T | null): element is T => Boolean(element && element.getClientRects().length > 0);
  const wish = dialog.querySelector(DIALOG_WISH);
  if (shown(wish)) return wish;
  if (touch) return null;
  const search = dialog.querySelector(DIALOG_SEARCH);
  if (shown(search)) return search;
  const frame = dialog.getBoundingClientRect();
  for (const field of dialog.querySelectorAll(DIALOG_FIELDS)) {
    if (!shown(field)) continue;
    // Only the first field counts: one further down would scroll the introduction out of view.
    const box = field.getBoundingClientRect();
    return box.top >= frame.top && box.bottom <= frame.bottom ? field : null;
  }
  return null;
}

/**
 * Where the focus goes when a dialog closes: back to what opened it, or, when that element is gone or switched off
 * meanwhile (a menu entry, a button that is busy), to the fallback, so the focus is never left on the page body. A
 * dialog that opens after its button was busy (publishing saves first) finds the focus on the body already; that is
 * no opener either.
 */
export function dialogReturn<T extends { isConnected: boolean; matches(selector: string): boolean }>(
  opener: T | null,
  fallback: T | null,
): T | null {
  if (opener?.isConnected && !opener.matches("body, :disabled, [inert], [inert] *")) return opener;
  return fallback?.isConnected ? fallback : null;
}
