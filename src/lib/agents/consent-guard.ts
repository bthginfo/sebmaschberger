/**
 * Arming of „Zugriff erlauben“ on the OAuth consent page against double-click-jacking: another site opens the consent
 * in a window under the cursor and lets a click meant for itself land on the button. The button only works after the
 * page has been visible and focused for `delayMs` without interruption and the person has used the page itself: a real
 * pointer movement of at least `minMove` pixels, or a press, tap or key outside the button. Leaving the window or hiding
 * the page disarms and forgets the interaction; coming back starts over.
 *
 * Pure logic with injected timers, so it is tested without a DOM (tests/agent-oauth.test.ts); agent-consent.tsx feeds
 * it the browser events (synthetic events from scripts are not trusted and never count) and decides `onApprove` by
 * position, because browsers deliver a press on a disabled button to the document instead of the button.
 */
export type ConsentGuardInput =
  | { type: "focus" | "blur" | "visible" | "hidden" }
  | { type: "pointermove"; x: number; y: number; trusted: boolean }
  | { type: "pointerdown" | "keydown"; trusted: boolean; onApprove: boolean };
export type ConsentGuard = { armed: () => boolean; handle: (input: ConsentGuardInput) => void; dispose: () => void };

export function createConsentGuard(options: {
  visible: boolean;
  focused: boolean;
  schedule: (run: () => void, ms: number) => unknown;
  cancel: (handle: unknown) => void;
  onChange: (armed: boolean) => void;
  delayMs?: number;
  minMove?: number;
}): ConsentGuard {
  const delayMs = options.delayMs ?? 1000,
    minMove = options.minMove ?? 8;
  let { visible, focused } = options,
    settled = false,
    interacted = false,
    origin: { x: number; y: number } | null = null,
    timer: unknown = null,
    armed = false;
  const update = () => {
    const next = visible && focused && settled && interacted;
    if (next !== armed) {
      armed = next;
      options.onChange(armed);
    }
  };
  const restart = () => {
    if (timer !== null) options.cancel(timer);
    timer = null;
    settled = false;
    if (visible && focused)
      timer = options.schedule(() => {
        timer = null;
        settled = true;
        update();
      }, delayMs);
    update();
  };
  const leave = () => {
    interacted = false;
    origin = null;
    restart();
  };
  restart();
  return {
    armed: () => armed,
    handle(input) {
      switch (input.type) {
        case "focus":
          if (!focused) {
            focused = true;
            restart();
          }
          return;
        case "visible":
          if (!visible) {
            visible = true;
            restart();
          }
          return;
        case "blur":
          focused = false;
          leave();
          return;
        case "hidden":
          visible = false;
          leave();
          return;
        case "pointermove":
          if (!input.trusted) return;
          // The first position is only the start: a window that opens under a resting cursor reports no distance.
          if (!origin) {
            origin = { x: input.x, y: input.y };
            return;
          }
          if (Math.hypot(input.x - origin.x, input.y - origin.y) >= minMove) {
            interacted = true;
            update();
          }
          return;
        default:
          // A press on the button itself is exactly the click a hijacking site delivers, so it never arms.
          if (input.trusted && !input.onApprove) {
            interacted = true;
            update();
          }
      }
    },
    dispose() {
      if (timer !== null) options.cancel(timer);
      timer = null;
    },
  };
}
