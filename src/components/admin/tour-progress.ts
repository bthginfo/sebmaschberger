// Whether this browser has finished the guided tour. The workspace frame reads and sets it without loading the tour.
/** v5: the short tour replaces this website's v4 tour and is offered again once. scripts/help-guides/capture.mjs marks the same key as complete. */
export const guidedTourStorageKey = "ws-admin-guided-tour-v5";
export function browserTourComplete() {
  try {
    return window.localStorage.getItem(guidedTourStorageKey) === "complete";
  } catch {
    return false;
  }
}
export function markBrowserTourComplete() {
  try {
    window.localStorage.setItem(guidedTourStorageKey, "complete");
  } catch {
    /* The tour remains closed for this visit when storage is unavailable. */
  }
}
