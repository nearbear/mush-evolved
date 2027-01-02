// Where keyboard focus goes when a text window or terminal in the room view closes: back to the button that opened it, or where that is
// gone or on a hidden phone tab, to the Inspect panel, or else the room's list (RoomList). Otherwise the browser drops it on the page.

const FALLBACKS = [".inspect", '.sr-only[aria-keyshortcuts="R"]'];

/** Call it once the close has rendered (flushSync): what is hidden can't take focus. */
export function returnFocus(opener: Element | null): void {
  const fallbacks = FALLBACKS.map((selector) => document.querySelector(selector));
  for (const element of [opener, ...fallbacks]) {
    if (!(element instanceof HTMLElement) || element === document.body) continue;
    element.focus({ preventScroll: true });
    if (document.activeElement === element) return;
  }
}
