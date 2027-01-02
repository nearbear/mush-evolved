// One of the room view's focusable overlays (#582): the inventory, your notes, the trackers and the map. A layer over the
// room view holding a button in the upper-right corner and, while open, a panel that fills the room view (inventory.css).
// GameView owns which one is open (useRoomFocus). The corner buttons are hidden meanwhile. Closes on the panel's × (CloseButton),
// Escape (useRoomFocus) or the phone's back button; a press elsewhere leaves it open. A non-modal dialog: the rest of the screen stays usable.

import { flushSync } from "react-dom";
import { type CSSProperties, type ReactNode, type RefObject, useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

/** The corner buttons (the sack, the notes and trackers buttons) and the phone's alerts beside them. */
const BUTTONS = ".inventory-toggle, .notes-controls, .room-alerts";
/** How far to keep from them and the room view's edges, in px (0.5rem). */
const MARGIN = 8;

/**
 * The top and bottom offsets inside `room` (the room view) of what is clear of the corner buttons: under them in a room, over them where
 * they are at the bottom (a lost place). Undefined while the room view is hidden (another phone tab). For the cockpits' scene.
 */
function measureBand(room: Element): { top: number; bottom: number } | undefined {
  if (room.getClientRects().length === 0) return undefined;
  const box = room.getBoundingClientRect();
  const middle = (box.top + box.bottom) / 2;
  const drawn = [...room.querySelectorAll(BUTTONS)].filter((el) => el.getClientRects().length > 0);
  const rects = drawn.map((el) => el.getBoundingClientRect());
  const upper = rects.filter((r) => (r.top + r.bottom) / 2 < middle);
  const lower = rects.filter((r) => (r.top + r.bottom) / 2 >= middle);
  const top = Math.max(box.top, ...upper.map((r) => r.bottom));
  const bottom = Math.min(box.bottom, ...lower.map((r) => r.top));
  return { top: top - box.top + MARGIN, bottom: box.bottom - bottom + MARGIN };
}

/** measureBand for what `rootRef` is in, measured on layout and whenever the room view or the buttons resize. */
export function useBand(open: boolean, rootRef: RefObject<HTMLElement | null>): CSSProperties | undefined {
  const [band, setBand] = useState<{ top: number; bottom: number }>();
  const measure = useCallback(() => {
    const room = rootRef.current?.closest(".room-view");
    const next = room && measureBand(room);
    if (!next) return; // a hidden phone tab: measure when it shows
    setBand((old) => (old?.top === next.top && old.bottom === next.bottom ? old : next));
  }, [rootRef]);
  // After every render too: the buttons move without resizing.
  useLayoutEffect(() => {
    if (open) measure();
  });
  useLayoutEffect(() => {
    const room = rootRef.current?.closest(".room-view");
    if (!open || !room) return;
    const ro = new ResizeObserver(measure);
    ro.observe(room);
    for (const el of room.querySelectorAll(BUTTONS)) ro.observe(el);
    return () => ro.disconnect();
  }, [open, measure, rootRef]);
  return open && band ? { top: band.top, bottom: band.bottom } : undefined;
}

export function RoomOverlay({
  name,
  label,
  open,
  onOpenChange,
  keepMounted = false,
  panel,
  controls,
}: {
  /** The overlay's class stem: `<name>-overlay` on the layer, `<name>-popup` on the panel, `<name>-controls` on the buttons. */
  name: string;
  /** The panel's accessible name. */
  label: string;
  /** Controlled by the room view's focus (useRoomFocus): at most one overlay is open. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Closed, the panel is hidden instead of unmounted, so what is going on in it is kept. */
  keepMounted?: boolean;
  /** The panel's body, rendered only while open (or `keepMounted`). `closePanel` is for its ×: it returns keyboard focus to the overlay's button. */
  panel: (closePanel: () => void) => ReactNode;
  /** The buttons, given the open panel's id for their `aria-controls`. */
  controls: (panelId: string | undefined) => ReactNode;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const close = useCallback(() => onOpenChange(false), [onOpenChange]);
  useEffect(() => {
    if (!open) return;
    const dialog = rootRef.current?.querySelector<HTMLElement>('[role="dialog"]');
    const field = dialog?.querySelector<HTMLElement>("[data-autofocus]"); // a form's text field
    (field ?? dialog)?.focus({ preventScroll: true });
  }, [open]);
  const closePanel = () => {
    flushSync(close); // the buttons are hidden, and can't take focus, until the panel has closed
    rootRef.current?.querySelector<HTMLElement>(`.${name}-controls button`)?.focus({ preventScroll: true });
  };
  return (
    <div className={`room-overlay ${name}-overlay`} data-open={open || undefined} ref={rootRef}>
      {(open || keepMounted) && (
        <section hidden={!open} id={panelId} role="dialog" tabIndex={-1} className={`panel room-overlay-panel ${name}-popup`} aria-label={label}>
          {panel(closePanel)}
        </section>
      )}
      <div className={`${name}-controls`}>{controls(open ? panelId : undefined)}</div>
    </div>
  );
}
