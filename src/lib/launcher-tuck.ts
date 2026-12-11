/**
 * The floating assistant button on phones (src/components/admin/cms-assistant-loader.tsx, section 1.60 of
 * src/styles/cms-glass.css).
 *
 * The button sits over the lower right corner of the page. While someone reads on (the page moves down) or types, it
 * steps aside, so it never rests on the text or the field in use. It returns on the way back up and at both ends of
 * the page: at the top nothing has been read yet, and at the end every page keeps room below its content.
 */
export interface LauncherScroll {
  /** The scroll position the direction is measured from. */
  top: number;
  tucked: boolean;
}

/** Distance from the top or the end within which the button always shows. */
export const LAUNCHER_EDGE = 24;
/** Movements below this are a resting finger, not a direction. */
export const LAUNCHER_STEP = 8;

/** `max` is the furthest scroll position: the height of the page minus the height of the window. */
export function launcherScroll(state: LauncherScroll, top: number, max: number): LauncherScroll {
  if (top <= LAUNCHER_EDGE || max - top <= LAUNCHER_EDGE) return { top, tucked: false };
  const moved = top - state.top;
  if (Math.abs(moved) < LAUNCHER_STEP) return state;
  return { top, tucked: moved > 0 };
}

/** Fields that bring up the keyboard of a phone or a picker over the lower half of the screen. */
export const LAUNCHER_TYPING =
  'textarea, select, [contenteditable="true"], [contenteditable=""], input:not([type="checkbox"], [type="radio"], [type="range"], [type="button"], [type="submit"], [type="reset"], [type="color"], [type="file"], [type="hidden"])';
